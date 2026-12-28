import { Clock, Context, Data, Effect, Either, Layer, Option, Redacted } from "effect";
import {
  type ApiKeyEnvironment,
  generateApiKey,
  hashApiKey,
  hashesEqual,
  parseApiKey,
} from "./api-key-format";
import { AuthConfig } from "./config";
import {
  apiKeyAuth,
  type AuthContext,
  type CurrentUser,
  type ForbiddenError,
  requirePermission,
  requireUserId,
  type UnauthorizedError,
} from "./context";
import { ApiKeyScopes, normalizePermissions, type Permission } from "./permissions";

/**
 * Organization API keys for machine callers.
 *
 * `@repo/auth` owns everything about a key except where it is kept: generation,
 * hashing, validation, scope capping and the `AuthContext` it resolves to. The
 * product supplies an `ApiKeyStore` over its own table, exactly as it supplies a
 * schema to `@repo/db`, so this package stays table-free.
 *
 * Invariants:
 * - The plaintext exists once, in the `CreatedApiKey` returned to the creator, as a
 *   `Redacted` value. Only its hash, prefix and last four characters are stored.
 * - A key belongs to exactly one organization and acts only as it.
 * - A key's scopes are a subset of what its creator held when it was created, and
 *   never include a non-delegable permission.
 * - Revoked and expired keys, and keys of a deleted organization, resolve to nothing.
 */

/** What a store returns. Never carries the hash. */
export interface ApiKeyRecord {
  readonly id: string;
  readonly orgId: string;
  readonly name: string;
  readonly prefix: string;
  readonly lastFour: string;
  readonly scopes: ReadonlyArray<string>;
  readonly createdBy: string;
  readonly createdAt: Date;
  readonly expiresAt: Date | null;
  readonly revokedAt: Date | null;
  readonly lastUsedAt: Date | null;
}

/** A row found by hash during authentication, with its organization's state. */
export interface ApiKeyLookup extends ApiKeyRecord {
  readonly keyHash: string;
  /** False when the organization is unknown locally or was deleted in Clerk. */
  readonly orgActive: boolean;
  readonly plan: string | null;
}

export interface NewApiKeyRecord {
  readonly orgId: string;
  readonly name: string;
  readonly prefix: string;
  readonly lastFour: string;
  readonly keyHash: string;
  readonly scopes: ReadonlyArray<Permission>;
  readonly createdBy: string;
  readonly expiresAt: Date | null;
}

export type InsertApiKeyResult =
  | { readonly _tag: "Inserted"; readonly key: ApiKeyRecord }
  | { readonly _tag: "LimitReached" }
  | { readonly _tag: "OrganizationNotFound" };

/** Any failure inside a store. Unclassified on purpose: a storage fault is not the caller's. */
export class ApiKeyStoreError extends Data.TaggedError("ApiKeyStoreError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

/**
 * Product-supplied persistence. Each org-bound method acts for exactly `orgId`;
 * `insert` must enforce `maxActive` atomically (two concurrent creates cannot both
 * take the last slot).
 */
export interface ApiKeyStoreShape {
  readonly insert: (
    record: NewApiKeyRecord,
    options: { readonly maxActive: number; readonly now: Date },
  ) => Effect.Effect<InsertApiKeyResult, ApiKeyStoreError>;
  readonly findByHash: (
    keyHash: string,
  ) => Effect.Effect<Option.Option<ApiKeyLookup>, ApiKeyStoreError>;
  readonly list: (orgId: string) => Effect.Effect<ReadonlyArray<ApiKeyRecord>, ApiKeyStoreError>;
  /** Sets `revoked_at` if unset. Returns the key as it now is, or none for an unknown id. */
  readonly revoke: (
    orgId: string,
    id: string,
    at: Date,
  ) => Effect.Effect<Option.Option<ApiKeyRecord>, ApiKeyStoreError>;
  readonly touch: (orgId: string, id: string, at: Date) => Effect.Effect<void, ApiKeyStoreError>;
}

export class ApiKeyStore extends Context.Tag("@repo/auth/ApiKeyStore")<
  ApiKeyStore,
  ApiKeyStoreShape
>() {}

export type ApiKeyErrorReason = "invalid_request" | "rate_limited" | "not_found";

const MESSAGES: Readonly<Record<ApiKeyErrorReason, string>> = {
  invalid_request: "Invalid API key request",
  rate_limited: "Too many active API keys for this organization",
  not_found: "Organization not found",
};

/** Client-facing failure. `reason` maps to a transport code; `detail` stays in logs. */
export class ApiKeyError extends Data.TaggedError("ApiKeyError")<{
  readonly reason: ApiKeyErrorReason;
  readonly detail: string;
}> {
  override get message(): string {
    return MESSAGES[this.reason];
  }
}

/** Why a presented key did not authenticate. Logged and counted, never returned. */
export type ApiKeyRejection =
  | "malformed"
  | "unknown"
  | "revoked"
  | "expired"
  | "organization_inactive"
  | "store_unavailable";

export interface CreateApiKeyInput {
  readonly name: string;
  readonly scopes: ReadonlyArray<Permission>;
  readonly environment: ApiKeyEnvironment;
  readonly expiresAt: Date | null;
}

export interface CreatedApiKey {
  readonly key: ApiKeyRecord;
  /** Return this to the creator exactly once, then drop it. */
  readonly secret: Redacted.Redacted<string>;
}

type Guarded<A> = Effect.Effect<
  A,
  ApiKeyError | ApiKeyStoreError | UnauthorizedError | ForbiddenError,
  CurrentUser
>;

export interface ApiKeyServiceShape {
  readonly create: (input: CreateApiKeyInput) => Guarded<CreatedApiKey>;
  readonly list: () => Guarded<ReadonlyArray<ApiKeyRecord>>;
  readonly revoke: (id: string) => Guarded<Option.Option<ApiKeyRecord>>;
  /** Never fails: a bad key is a `Left` the authenticator records, not an error. */
  readonly authenticate: (
    token: string,
  ) => Effect.Effect<Either.Either<AuthContext, ApiKeyRejection>>;
}

export class ApiKeyService extends Context.Tag("@repo/auth/ApiKeyService")<
  ApiKeyService,
  ApiKeyServiceShape
>() {}

export interface ApiKeyServiceOptions {
  /** Per-organization cap on unrevoked, unexpired keys. */
  readonly maxActivePerOrg?: number;
  /** `last_used_at` is written at most this often per key, to keep reads cheap. */
  readonly touchIntervalMs?: number;
}

export const DEFAULT_MAX_ACTIVE_KEYS = 25;
const DEFAULT_TOUCH_INTERVAL_MS = 60_000;
export const MAX_API_KEY_NAME_LENGTH = 64;

// oxlint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001F\u007F]/;

const invalid = (detail: string) => new ApiKeyError({ reason: "invalid_request", detail });

const validateName = (raw: string): Either.Either<string, ApiKeyError> => {
  const name = raw.trim();
  if (name === "") return Either.left(invalid("empty name"));
  if ([...name].length > MAX_API_KEY_NAME_LENGTH) return Either.left(invalid("name too long"));
  if (CONTROL_CHARACTERS.test(name)) return Either.left(invalid("name has control characters"));
  return Either.right(name);
};

/**
 * The scopes a creator may grant: each must be delegable and held by the creator
 * in this organization. Any other scope fails the whole request rather than being
 * quietly dropped, so a caller never believes a key can do more than it can.
 */
export const validateScopes = (
  requested: ReadonlyArray<string>,
  held: ReadonlyArray<Permission>,
): Either.Either<ReadonlyArray<Permission>, ApiKeyError> => {
  if (requested.length === 0) return Either.left(invalid("no scopes"));
  const granted: Array<Permission> = [];
  for (const scope of requested) {
    const delegable = ApiKeyScopes.find((permission) => permission === scope);
    if (delegable === undefined) return Either.left(invalid(`scope ${scope} is not delegable`));
    if (!held.includes(delegable)) return Either.left(invalid(`creator lacks ${scope}`));
    granted.push(delegable);
  }
  return Either.right(normalizePermissions(granted));
};

/** What a stored key can do now: its scopes, minus anything no longer delegable. */
export const effectiveScopes = (stored: ReadonlyArray<string>): ReadonlyArray<Permission> =>
  normalizePermissions(ApiKeyScopes.filter((permission) => stored.includes(permission)));

const now = Effect.map(Clock.currentTimeMillis, (ms) => new Date(ms));

export const makeApiKeyService = (
  options: ApiKeyServiceOptions = {},
): Effect.Effect<ApiKeyServiceShape, never, ApiKeyStore | AuthConfig> =>
  Effect.gen(function* () {
    const store = yield* ApiKeyStore;
    const config = yield* AuthConfig;
    const maxActive = options.maxActivePerOrg ?? DEFAULT_MAX_ACTIVE_KEYS;
    const touchInterval = options.touchIntervalMs ?? DEFAULT_TOUCH_INTERVAL_MS;
    const hash = (token: string) => hashApiKey(token, config.apiKeyPepper);

    const create: ApiKeyServiceShape["create"] = (input) =>
      Effect.gen(function* () {
        // A key is always made by a person: `api_keys:manage` is not delegable,
        // so a key can never reach this path, and `created_by` is a user id.
        const org = yield* requirePermission("api_keys:manage");
        const userId = yield* requireUserId;
        const name = yield* validateName(input.name);
        const scopes = yield* validateScopes(input.scopes, org.orgPermissions);
        const at = yield* now;
        if (input.expiresAt !== null) {
          // `Invalid Date` compares false with everything, so it must be refused
          // explicitly or it would pass as "in the future".
          const expiry = input.expiresAt.getTime();
          if (!Number.isFinite(expiry)) return yield* invalid("expiry is not a valid date");
          if (expiry <= at.getTime()) return yield* invalid("expiry is not in the future");
        }

        const generated = generateApiKey(input.environment);
        const result = yield* store.insert(
          {
            orgId: org.orgId,
            name,
            prefix: generated.prefix,
            lastFour: generated.lastFour,
            keyHash: hash(Redacted.value(generated.secret)),
            scopes,
            createdBy: userId,
            expiresAt: input.expiresAt,
          },
          { maxActive, now: at },
        );

        switch (result._tag) {
          case "Inserted":
            yield* Effect.logInfo("api key created").pipe(
              Effect.annotateLogs({ apiKeyId: result.key.id, orgId: org.orgId }),
            );
            return { key: result.key, secret: generated.secret };
          case "LimitReached":
            return yield* new ApiKeyError({ reason: "rate_limited", detail: `limit ${maxActive}` });
          case "OrganizationNotFound":
            return yield* new ApiKeyError({
              reason: "not_found",
              detail: "organization not synced",
            });
        }
      });

    const list: ApiKeyServiceShape["list"] = () =>
      Effect.flatMap(requirePermission("api_keys:manage"), (org) => store.list(org.orgId));

    const revoke: ApiKeyServiceShape["revoke"] = (id) =>
      Effect.gen(function* () {
        const org = yield* requirePermission("api_keys:manage");
        const revoked = yield* store.revoke(org.orgId, id, yield* now);
        if (Option.isSome(revoked)) {
          yield* Effect.logInfo("api key revoked").pipe(
            Effect.annotateLogs({ apiKeyId: id, orgId: org.orgId }),
          );
        }
        return revoked;
      });

    const authenticate: ApiKeyServiceShape["authenticate"] = (token) =>
      Effect.gen(function* () {
        if (Option.isNone(parseApiKey(token))) return Either.left("malformed" as const);
        const digest = hash(token);
        const found = yield* store.findByHash(digest);
        if (Option.isNone(found) || !hashesEqual(found.value.keyHash, digest)) {
          return Either.left("unknown" as const);
        }
        const key = found.value;
        const at = yield* now;
        if (key.revokedAt !== null) return Either.left("revoked" as const);
        if (key.expiresAt !== null && key.expiresAt.getTime() <= at.getTime()) {
          return Either.left("expired" as const);
        }
        if (!key.orgActive) return Either.left("organization_inactive" as const);

        if (key.lastUsedAt === null || at.getTime() - key.lastUsedAt.getTime() >= touchInterval) {
          // Bookkeeping only: a failed write must not fail an otherwise valid call.
          yield* store
            .touch(key.orgId, key.id, at)
            .pipe(
              Effect.catchAll((error) =>
                Effect.logWarning("api key touch failed").pipe(
                  Effect.annotateLogs({ apiKeyId: key.id, operation: error.operation }),
                ),
              ),
            );
        }

        return Either.right(
          apiKeyAuth({
            apiKeyId: key.id,
            orgId: key.orgId,
            scopes: effectiveScopes(key.scopes),
            ...(key.plan === null ? {} : { plan: key.plan }),
          }),
        );
      }).pipe(
        Effect.catchTag("ApiKeyStoreError", (error) =>
          Effect.logError("api key lookup failed").pipe(
            Effect.annotateLogs({ operation: error.operation }),
            Effect.as(Either.left("store_unavailable" as const)),
          ),
        ),
      );

    return { create, list, revoke, authenticate };
  });

/** `ApiKeyService` over the product's `ApiKeyStore`. */
export const ApiKeyServiceLive = (
  options: ApiKeyServiceOptions = {},
): Layer.Layer<ApiKeyService, never, ApiKeyStore | AuthConfig> =>
  Layer.effect(ApiKeyService, makeApiKeyService(options));
