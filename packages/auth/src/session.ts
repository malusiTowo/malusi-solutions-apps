import { createHash } from "node:crypto";
import { type ClerkClient, createClerkClient } from "@clerk/backend";
import { Option, Redacted } from "effect";
import type { AuthConfigShape } from "./config";
import { type AuthContext, sessionAuth } from "./context";
import { permissionsFor, roleFromClerk } from "./permissions";

/**
 * Clerk session verification, isolated so the rest of the package never touches
 * a Clerk type.
 */

const clients = new Map<string, ClerkClient>();

/**
 * One Clerk client per distinct configuration, for the life of the process. The
 * cache key is a digest, so the secret is not held a second time as a map key.
 */
export const clerkClientFor = (config: AuthConfigShape): Option.Option<ClerkClient> =>
  Option.map(config.secretKey, (secret) => {
    const secretKey = Redacted.value(secret);
    const publishableKey = Option.getOrUndefined(config.publishableKey);
    const jwtKey = Option.getOrUndefined(config.jwtKey);
    const key = createHash("sha256")
      .update([secretKey, publishableKey ?? "", jwtKey ?? ""].join("\u0000"))
      .digest("hex");
    const cached = clients.get(key);
    if (cached !== undefined) return cached;
    const client = createClerkClient({
      secretKey,
      ...(publishableKey === undefined ? {} : { publishableKey }),
      ...(jwtKey === undefined ? {} : { jwtKey }),
    });
    clients.set(key, client);
    return client;
  });

/** Test-only view of the cache size, to prove clients are reused. */
export const clerkClientCount = (): number => clients.size;

/** The subset of Clerk's signed-in auth object this package reads. */
export interface ClerkSessionClaims {
  readonly userId: string;
  readonly sessionId: string;
  readonly orgId?: string | null | undefined;
  readonly orgRole?: string | null | undefined;
  readonly orgPermissions?: ReadonlyArray<string> | null | undefined;
  readonly actor?: { readonly sub?: unknown } | null | undefined;
}

/**
 * Map verified Clerk claims to an `AuthContext`. The role decides the baseline
 * permissions; custom permission claims can only add names this package already
 * knows (see `permissionsFor`).
 */
export const fromClerkSession = (claims: ClerkSessionClaims): AuthContext => {
  const orgId = typeof claims.orgId === "string" && claims.orgId !== "" ? claims.orgId : null;
  const orgRole = orgId === null ? null : roleFromClerk(claims.orgRole);
  const claimed = Array.isArray(claims.orgPermissions)
    ? claims.orgPermissions.filter((p): p is string => typeof p === "string")
    : [];
  const actorSub = claims.actor?.sub;
  return sessionAuth({
    userId: claims.userId,
    sessionId: claims.sessionId,
    orgId,
    orgRole,
    orgPermissions: orgId === null ? [] : permissionsFor(orgRole, claimed),
    actor: typeof actorSub === "string" && actorSub !== "" ? { sub: actorSub } : null,
  });
};

export type SessionOutcome =
  | { readonly _tag: "SignedIn"; readonly auth: AuthContext }
  | { readonly _tag: "Rejected"; readonly reason: string };

export const verifySession = async (
  client: ClerkClient,
  request: Request,
  config: AuthConfigShape,
): Promise<SessionOutcome> => {
  const jwtKey = Option.getOrUndefined(config.jwtKey);
  const state = await client.authenticateRequest(request, {
    ...(config.authorizedParties.length === 0
      ? {}
      : { authorizedParties: [...config.authorizedParties] }),
    ...(jwtKey === undefined ? {} : { jwtKey }),
  });
  if (state.status !== "signed-in") {
    return { _tag: "Rejected", reason: state.reason };
  }
  const auth = state.toAuth();
  if (auth === null || !auth.userId || !auth.sessionId) {
    return { _tag: "Rejected", reason: "no-user" };
  }
  return { _tag: "SignedIn", auth: fromClerkSession(auth) };
};
