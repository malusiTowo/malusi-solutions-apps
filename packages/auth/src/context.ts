import { Context, Data, Effect } from "effect";
import type { OrgRole, Permission } from "./permissions";

export type AuthMethod = "session" | "api_key" | "anonymous";

/** RFC 8693 `act` claim: who is acting on the user's behalf (Clerk impersonation). */
export interface Actor {
  readonly sub: string;
}

/**
 * Who a request acts for, resolved server-side from a verified Clerk session or a
 * stored API key — never from anything the client can set directly.
 *
 * - `session`: `userId` and `sessionId` are set; `orgId`/`orgRole`/`orgPermissions`
 *   describe the active organization, or are `null`/`[]` when none is active.
 * - `api_key`: `userId` is `null` (a key is not a person), `orgId` is the key's
 *   organization, and `orgPermissions` are the key's scopes.
 * - `anonymous`: everything is `null`/`[]`.
 *
 * Build values with `anonymous`, `sessionAuth` and `apiKeyAuth` rather than by hand,
 * so these invariants hold everywhere.
 */
export interface AuthContext {
  readonly userId: string | null;
  readonly sessionId: string | null;
  readonly orgId: string | null;
  readonly orgRole: OrgRole | null;
  readonly orgPermissions: ReadonlyArray<Permission>;
  readonly actor: Actor | null;
  readonly authMethod: AuthMethod;
  readonly apiKeyId?: string;
  /** Derived server-side by billing; never accepted from a client. */
  readonly plan?: string;
}

export const anonymous: AuthContext = {
  userId: null,
  sessionId: null,
  orgId: null,
  orgRole: null,
  orgPermissions: [],
  actor: null,
  authMethod: "anonymous",
};

export interface SessionAuthInput {
  readonly userId: string;
  readonly sessionId: string;
  readonly orgId?: string | null;
  readonly orgRole?: OrgRole | null;
  readonly orgPermissions?: ReadonlyArray<Permission>;
  readonly actor?: Actor | null;
  readonly plan?: string;
}

/** A signed-in user. Org fields are dropped unless an organization is active. */
export const sessionAuth = (input: SessionAuthInput): AuthContext => {
  const orgId = input.orgId ?? null;
  return {
    userId: input.userId,
    sessionId: input.sessionId,
    orgId,
    orgRole: orgId === null ? null : (input.orgRole ?? null),
    orgPermissions: orgId === null ? [] : (input.orgPermissions ?? []),
    actor: input.actor ?? null,
    authMethod: "session",
    ...(input.plan === undefined ? {} : { plan: input.plan }),
  };
};

export interface ApiKeyAuthInput {
  readonly apiKeyId: string;
  readonly orgId: string;
  readonly scopes: ReadonlyArray<Permission>;
  readonly plan?: string;
}

/** A machine caller. It has no user and no role, only its key's scopes. */
export const apiKeyAuth = (input: ApiKeyAuthInput): AuthContext => ({
  userId: null,
  sessionId: null,
  orgId: input.orgId,
  orgRole: null,
  orgPermissions: input.scopes,
  actor: null,
  authMethod: "api_key",
  apiKeyId: input.apiKeyId,
  ...(input.plan === undefined ? {} : { plan: input.plan }),
});

export class UnauthorizedError extends Data.TaggedError("UnauthorizedError")<{
  readonly message: string;
}> {}

/**
 * The caller is known but not allowed. `reason` is the name `@repo/api` maps to
 * `FORBIDDEN`; the message is fixed so a denial never says which permission or
 * organization was involved. `detail` is for logs only.
 */
export class ForbiddenError extends Data.TaggedError("ForbiddenError")<{
  readonly detail: string;
}> {
  readonly reason = "forbidden" as const;
  override get message(): string {
    return "Forbidden";
  }
}

/** Effect service carrying the resolved auth context for the current request. */
export class CurrentUser extends Context.Tag("@repo/auth/CurrentUser")<
  CurrentUser,
  AuthContext
>() {}

const unauthenticated = () => new UnauthorizedError({ message: "Not authenticated" });

/** Succeeds with the signed-in user id, or fails with `UnauthorizedError`. */
export const requireUserId: Effect.Effect<string, UnauthorizedError, CurrentUser> = Effect.flatMap(
  CurrentUser,
  (auth) => (auth.userId ? Effect.succeed(auth.userId) : Effect.fail(unauthenticated())),
);

/** The active organization of a session, or the organization an API key belongs to. */
export interface OrgContext {
  readonly orgId: string;
  readonly orgRole: OrgRole | null;
  readonly orgPermissions: ReadonlyArray<Permission>;
  /** `null` for an API key. */
  readonly userId: string | null;
  readonly authMethod: Exclude<AuthMethod, "anonymous">;
  readonly apiKeyId?: string;
}

/**
 * Succeeds with the caller's organization. Fails with `UnauthorizedError` for an
 * anonymous caller and `ForbiddenError` for a signed-in user with no active org.
 */
export const requireOrg: Effect.Effect<
  OrgContext,
  UnauthorizedError | ForbiddenError,
  CurrentUser
> = Effect.flatMap(
  CurrentUser,
  (auth): Effect.Effect<OrgContext, UnauthorizedError | ForbiddenError> => {
    if (auth.authMethod === "anonymous") return Effect.fail(unauthenticated());
    if (!auth.orgId) {
      return Effect.fail(new ForbiddenError({ detail: "no active organization" }));
    }
    return Effect.succeed({
      orgId: auth.orgId,
      orgRole: auth.orgRole,
      orgPermissions: auth.orgPermissions,
      userId: auth.userId,
      authMethod: auth.authMethod,
      ...(auth.apiKeyId === undefined ? {} : { apiKeyId: auth.apiKeyId }),
    });
  },
);

export const hasPermission = (auth: AuthContext, permission: Permission): boolean =>
  auth.orgId !== null && auth.orgPermissions.includes(permission);

/** `requireOrg`, then `ForbiddenError` unless the caller holds `permission` in it. */
export const requirePermission = (
  permission: Permission,
): Effect.Effect<OrgContext, UnauthorizedError | ForbiddenError, CurrentUser> =>
  Effect.filterOrFail(
    requireOrg,
    (org) => org.orgPermissions.includes(permission),
    () => new ForbiddenError({ detail: `missing permission ${permission}` }),
  );
