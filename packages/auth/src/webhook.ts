import { createHmac, timingSafeEqual } from "node:crypto";
import { Data, Effect, Either, Exit, ParseResult, Schema } from "effect";

/**
 * Clerk webhooks, delivered by Svix.
 *
 * Deliberately free of the Clerk SDK — `node:crypto` plus Effect Schema, the same
 * shape as `@repo/sms/webhook` — so a route can verify and decode without
 * bundling a client. Each step is a separate pure function (`readSvixHeaders`,
 * `verifySvixSignature`, `isFreshSvixTimestamp`, `decodeClerkEvent`) so a generic
 * webhook pipeline can call them one at a time; `receiveClerkWebhook` strings them
 * together for a route that wants the whole flow.
 *
 * Events are normalised into `ClerkSyncEvent`s carrying a `version`: Clerk's
 * `updated_at` for upserts and the event time for deletions. A product's
 * `ClerkSyncHandler` applies an event only when its version is newer than what it
 * stored, which is what makes duplicate and out-of-order deliveries harmless.
 */

// -- verification ------------------------------------------------------------------

export interface SvixHeaders {
  readonly id: string;
  /** UNIX seconds. */
  readonly timestamp: string;
  /** Space-separated `v1,<base64>` entries; several during a secret rotation. */
  readonly signature: string;
}

export const DEFAULT_TOLERANCE_SECONDS = 300;
/** Clerk payloads are a few KiB; anything near this is not one. */
export const MAX_WEBHOOK_BODY_BYTES = 256 * 1024;

export const readSvixHeaders = (headers: Headers): SvixHeaders | null => {
  const id = headers.get("svix-id")?.trim();
  const timestamp = headers.get("svix-timestamp")?.trim();
  const signature = headers.get("svix-signature")?.trim();
  return id && timestamp && signature ? { id, timestamp, signature } : null;
};

/**
 * Constant-time HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`, keyed by the
 * base64 bytes after `whsec_`. `rawBody` must be the exact bytes received.
 */
export const verifySvixSignature = (input: {
  readonly rawBody: string;
  readonly headers: SvixHeaders;
  readonly secret: string;
}): boolean => {
  const key = Buffer.from(input.secret.trim().replace(/^whsec_/, ""), "base64");
  if (key.length === 0) return false;
  const signed = `${input.headers.id}.${input.headers.timestamp}.${input.rawBody}`;
  const expected = Buffer.from(
    createHmac("sha256", key).update(signed, "utf8").digest("base64"),
    "utf8",
  );
  return input.headers.signature.split(/\s+/).some((entry) => {
    const comma = entry.indexOf(",");
    if (comma === -1 || entry.slice(0, comma) !== "v1") return false;
    const actual = Buffer.from(entry.slice(comma + 1), "utf8");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  });
};

/** Rejects timestamps outside the replay window, in either direction (clock skew). */
export const isFreshSvixTimestamp = (
  timestamp: string,
  toleranceSeconds: number = DEFAULT_TOLERANCE_SECONDS,
  now: Date = new Date(),
): boolean => {
  if (!/^\d{1,12}$/.test(timestamp)) return false;
  return Math.abs(now.getTime() / 1000 - Number(timestamp)) <= toleranceSeconds;
};

export type ClerkWebhookRejection = "missing_headers" | "invalid_signature" | "stale";

export class ClerkWebhookError extends Data.TaggedError("ClerkWebhookError")<{
  readonly reason: ClerkWebhookRejection;
}> {}

/** Headers, signature, then freshness — in that order, so an unsigned request learns nothing about timing. */
export const verifyClerkWebhook = (input: {
  readonly rawBody: string;
  readonly headers: Headers;
  readonly secret: string;
  readonly toleranceSeconds?: number;
  readonly now?: Date;
}): Either.Either<SvixHeaders, ClerkWebhookError> => {
  const svix = readSvixHeaders(input.headers);
  if (svix === null) return Either.left(new ClerkWebhookError({ reason: "missing_headers" }));
  if (!verifySvixSignature({ rawBody: input.rawBody, headers: svix, secret: input.secret })) {
    return Either.left(new ClerkWebhookError({ reason: "invalid_signature" }));
  }
  if (!isFreshSvixTimestamp(svix.timestamp, input.toleranceSeconds, input.now)) {
    return Either.left(new ClerkWebhookError({ reason: "stale" }));
  }
  return Either.right(svix);
};

// -- decoding ----------------------------------------------------------------------

/** `user_…`, `org_…`, `orgmem_…`. Anything else is not an id Clerk issued. */
const ClerkId = Schema.String.pipe(
  Schema.minLength(1),
  Schema.maxLength(255),
  Schema.pattern(/^[A-Za-z0-9_-]+$/),
);
const Millis = Schema.Number.pipe(Schema.int(), Schema.nonNegative());
const OptionalText = Schema.optional(Schema.NullOr(Schema.String));

// Excess properties are ignored, so a field Clerk adds later does not break decoding.
const UserData = Schema.Struct({
  id: ClerkId,
  first_name: OptionalText,
  last_name: OptionalText,
  username: OptionalText,
  updated_at: Millis,
});

const DeletedData = Schema.Struct({
  id: ClerkId,
  deleted: Schema.optional(Schema.Boolean),
});

const OrganizationData = Schema.Struct({
  id: ClerkId,
  name: Schema.String.pipe(Schema.maxLength(1024)),
  slug: OptionalText,
  updated_at: Millis,
});

const MembershipData = Schema.Struct({
  id: ClerkId,
  role: Schema.String.pipe(Schema.minLength(1), Schema.maxLength(255)),
  organization: Schema.Struct({ id: ClerkId }),
  public_user_data: Schema.Struct({ user_id: ClerkId }),
  updated_at: Millis,
});

const eventSchema = <T extends string, D extends Schema.Schema.Any>(
  types: ReadonlyArray<T>,
  data: D,
) =>
  Schema.Struct({
    type: Schema.Literal(...(types as [T, ...Array<T>])),
    data,
    timestamp: Schema.optional(Millis),
  });

export const ClerkWebhookPayload = Schema.Union(
  eventSchema(["user.created", "user.updated"], UserData),
  eventSchema(["user.deleted"], DeletedData),
  eventSchema(["organization.created", "organization.updated"], OrganizationData),
  eventSchema(["organization.deleted"], DeletedData),
  eventSchema(["organizationMembership.created", "organizationMembership.updated"], MembershipData),
  eventSchema(["organizationMembership.deleted"], MembershipData),
);
export type ClerkWebhookPayload = typeof ClerkWebhookPayload.Type;

export interface ClerkUser {
  readonly id: string;
  /** The only profile field kept: no emails, phone numbers or images. */
  readonly displayName: string | null;
}

export interface ClerkOrganization {
  readonly id: string;
  readonly name: string;
  readonly slug: string | null;
}

export interface ClerkMembership {
  readonly id: string;
  readonly organizationId: string;
  readonly userId: string;
  /** The raw Clerk role key (`org:admin`). */
  readonly role: string;
}

export type ClerkSyncEvent =
  | { readonly _tag: "UserUpserted"; readonly user: ClerkUser; readonly version: Date }
  | { readonly _tag: "UserDeleted"; readonly userId: string; readonly version: Date }
  | {
      readonly _tag: "OrganizationUpserted";
      readonly organization: ClerkOrganization;
      readonly version: Date;
    }
  | {
      readonly _tag: "OrganizationDeleted";
      readonly organizationId: string;
      readonly version: Date;
    }
  | {
      readonly _tag: "MembershipUpserted";
      readonly membership: ClerkMembership;
      readonly version: Date;
    }
  | {
      readonly _tag: "MembershipDeleted";
      readonly membership: ClerkMembership;
      readonly version: Date;
    };

export const MAX_DISPLAY_NAME_LENGTH = 200;

const displayName = (data: typeof UserData.Type): string | null => {
  const full = [data.first_name, data.last_name]
    .filter((part): part is string => typeof part === "string" && part.trim() !== "")
    .map((part) => part.trim())
    .join(" ");
  const name = full !== "" ? full : (data.username?.trim() ?? "");
  return name === "" ? null : [...name].slice(0, MAX_DISPLAY_NAME_LENGTH).join("");
};

const membership = (data: typeof MembershipData.Type): ClerkMembership => ({
  id: data.id,
  organizationId: data.organization.id,
  userId: data.public_user_data.user_id,
  role: data.role,
});

/**
 * `deliveredAt` stands in for the event time when the payload has none; it should
 * be the verified `svix-timestamp`.
 */
export const toSyncEvent = (payload: ClerkWebhookPayload, deliveredAt: Date): ClerkSyncEvent => {
  const occurredAt = payload.timestamp === undefined ? deliveredAt : new Date(payload.timestamp);
  switch (payload.type) {
    case "user.created":
    case "user.updated":
      return {
        _tag: "UserUpserted",
        user: { id: payload.data.id, displayName: displayName(payload.data) },
        version: new Date(payload.data.updated_at),
      };
    case "user.deleted":
      return { _tag: "UserDeleted", userId: payload.data.id, version: occurredAt };
    case "organization.created":
    case "organization.updated":
      return {
        _tag: "OrganizationUpserted",
        organization: {
          id: payload.data.id,
          name: payload.data.name,
          slug: payload.data.slug?.trim() || null,
        },
        version: new Date(payload.data.updated_at),
      };
    case "organization.deleted":
      return { _tag: "OrganizationDeleted", organizationId: payload.data.id, version: occurredAt };
    case "organizationMembership.created":
    case "organizationMembership.updated":
      return {
        _tag: "MembershipUpserted",
        membership: membership(payload.data),
        version: new Date(payload.data.updated_at),
      };
    case "organizationMembership.deleted":
      return {
        _tag: "MembershipDeleted",
        membership: membership(payload.data),
        // A deletion must outrank the membership's last update even when Clerk
        // reports both in the same millisecond.
        version: new Date(Math.max(occurredAt.getTime(), payload.data.updated_at + 1)),
      };
  }
};

export type ClerkDecodeFailure = "invalid_json" | "unknown_event";

export class ClerkDecodeError extends Data.TaggedError("ClerkDecodeError")<{
  readonly reason: ClerkDecodeFailure;
  /** Schema detail for logs. Never echoed to the sender. */
  readonly detail: string;
}> {}

const decodePayload = Schema.decodeUnknownEither(ClerkWebhookPayload);

/** `Left` for anything not modelled — acknowledge those, retrying will not help. */
export const decodeClerkEvent = (
  rawBody: string,
  deliveredAt: Date,
): Either.Either<ClerkSyncEvent, ClerkDecodeError> => {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return Either.left(new ClerkDecodeError({ reason: "invalid_json", detail: "not JSON" }));
  }
  return Either.match(decodePayload(json), {
    onLeft: (error) =>
      Either.left(
        new ClerkDecodeError({
          reason: "unknown_event",
          detail: ParseResult.TreeFormatter.formatErrorSync(error).slice(0, 500),
        }),
      ),
    onRight: (payload) => Either.right(toSyncEvent(payload, deliveredAt)),
  });
};

// -- applying ----------------------------------------------------------------------

/**
 * What a product implements against its own tables. Every method must be
 * idempotent and must ignore an event whose `version` is not newer than the row's,
 * so redelivered and reordered events converge on the same state. Deletions are
 * best kept as tombstones carrying their version, or a late upsert would
 * resurrect the row.
 */
export interface ClerkSyncHandler<E, R> {
  readonly upsertUser: (user: ClerkUser, version: Date) => Effect.Effect<void, E, R>;
  readonly deleteUser: (userId: string, version: Date) => Effect.Effect<void, E, R>;
  readonly upsertOrganization: (
    organization: ClerkOrganization,
    version: Date,
  ) => Effect.Effect<void, E, R>;
  readonly deleteOrganization: (organizationId: string, version: Date) => Effect.Effect<void, E, R>;
  readonly upsertMembership: (
    membership: ClerkMembership,
    version: Date,
  ) => Effect.Effect<void, E, R>;
  readonly deleteMembership: (
    membership: ClerkMembership,
    version: Date,
  ) => Effect.Effect<void, E, R>;
}

export const applyClerkEvent = <E, R>(
  handler: ClerkSyncHandler<E, R>,
  event: ClerkSyncEvent,
): Effect.Effect<void, E, R> => {
  switch (event._tag) {
    case "UserUpserted":
      return handler.upsertUser(event.user, event.version);
    case "UserDeleted":
      return handler.deleteUser(event.userId, event.version);
    case "OrganizationUpserted":
      return handler.upsertOrganization(event.organization, event.version);
    case "OrganizationDeleted":
      return handler.deleteOrganization(event.organizationId, event.version);
    case "MembershipUpserted":
      return handler.upsertMembership(event.membership, event.version);
    case "MembershipDeleted":
      return handler.deleteMembership(event.membership, event.version);
  }
};

// -- the whole flow ----------------------------------------------------------------

export type ClerkWebhookOutcome =
  | { readonly _tag: "NotConfigured" }
  | { readonly _tag: "Rejected"; readonly reason: ClerkWebhookRejection | "too_large" }
  | { readonly _tag: "Ignored"; readonly eventId: string; readonly reason: ClerkDecodeFailure }
  | { readonly _tag: "Processed"; readonly eventId: string; readonly event: ClerkSyncEvent["_tag"] }
  | { readonly _tag: "Failed"; readonly eventId: string; readonly cause: unknown };

export interface ReceiveClerkWebhookOptions {
  readonly secret: string | undefined;
  /** Runs the sync on the product's runtime. A failed `Exit` becomes a 500 so Svix retries. */
  readonly handle: (event: ClerkSyncEvent) => Promise<Exit.Exit<unknown, unknown>>;
  readonly toleranceSeconds?: number;
  readonly now?: () => Date;
}

const tooLarge = (request: Request): boolean => {
  const declared = Number(request.headers.get("content-length") ?? "0");
  return Number.isFinite(declared) && declared > MAX_WEBHOOK_BODY_BYTES;
};

/**
 * 501 unconfigured, 400 missing signature headers, 413 oversized, 401 invalid or
 * stale signature, 200 (`ignored`) for shapes not modelled, 500 only when the
 * handler fails.
 */
export const receiveClerkWebhook = async (
  request: Request,
  options: ReceiveClerkWebhookOptions,
): Promise<ClerkWebhookOutcome> => {
  const secret = options.secret?.trim();
  if (!secret) return { _tag: "NotConfigured" };
  if (readSvixHeaders(request.headers) === null) {
    return { _tag: "Rejected", reason: "missing_headers" };
  }
  if (tooLarge(request)) return { _tag: "Rejected", reason: "too_large" };

  // The signature covers the exact bytes, and a body can be read only once.
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
    return { _tag: "Rejected", reason: "too_large" };
  }

  const verified = verifyClerkWebhook({
    rawBody,
    headers: request.headers,
    secret,
    ...(options.toleranceSeconds === undefined
      ? {}
      : { toleranceSeconds: options.toleranceSeconds }),
    now: options.now?.() ?? new Date(),
  });
  if (Either.isLeft(verified)) return { _tag: "Rejected", reason: verified.left.reason };

  const eventId = verified.right.id;
  const decoded = decodeClerkEvent(rawBody, new Date(Number(verified.right.timestamp) * 1000));
  if (Either.isLeft(decoded)) return { _tag: "Ignored", eventId, reason: decoded.left.reason };

  let exit: Exit.Exit<unknown, unknown>;
  try {
    exit = await options.handle(decoded.right);
  } catch (cause) {
    return { _tag: "Failed", eventId, cause };
  }
  return Exit.isSuccess(exit)
    ? { _tag: "Processed", eventId, event: decoded.right._tag }
    : { _tag: "Failed", eventId, cause: exit.cause };
};

const STATUS: Readonly<Record<ClerkWebhookOutcome["_tag"], number>> = {
  NotConfigured: 501,
  Rejected: 401,
  Ignored: 200,
  Processed: 200,
  Failed: 500,
};

export const clerkWebhookResponse = (outcome: ClerkWebhookOutcome): Response => {
  switch (outcome._tag) {
    case "NotConfigured":
      return new Response("Clerk webhooks not configured", { status: STATUS.NotConfigured });
    case "Rejected":
      if (outcome.reason === "missing_headers") {
        return new Response("Missing signature headers", { status: 400 });
      }
      if (outcome.reason === "too_large") return new Response("Payload too large", { status: 413 });
      return new Response(outcome.reason === "stale" ? "Stale webhook" : "Invalid signature", {
        status: STATUS.Rejected,
      });
    case "Ignored":
      return Response.json({ received: true, ignored: true });
    case "Processed":
      return Response.json({ received: true });
    case "Failed":
      return new Response("Handler failed", { status: STATUS.Failed });
  }
};

/** Effect-flavoured run helper for `ReceiveClerkWebhookOptions.handle`. */
export const runSync =
  <E, R>(
    handler: ClerkSyncHandler<E, R>,
    run: (effect: Effect.Effect<void, E, R>) => Promise<Exit.Exit<void, E>>,
  ) =>
  (event: ClerkSyncEvent): Promise<Exit.Exit<void, E>> =>
    run(applyClerkEvent(handler, event));
