import { Effect, Exit } from "effect";
import { describe, expect, it } from "vitest";
import {
  anonymous,
  apiKeyAuth,
  type AuthContext,
  CurrentUser,
  hasPermission,
  requireOrg,
  requirePermission,
  requireUserId,
  sessionAuth,
} from "./context";
import {
  ApiKeyScopes,
  NonDelegablePermissions,
  Permissions,
  permissionFromClerk,
  permissionsFor,
  RolePermissions,
  roleFromClerk,
} from "./permissions";

const as =
  (auth: AuthContext) =>
  <A, E>(effect: Effect.Effect<A, E, CurrentUser>) =>
    Effect.runSyncExit(Effect.provideService(effect, CurrentUser, auth));

const signedIn = sessionAuth({ userId: "user_a", sessionId: "sess_a" });
const member = sessionAuth({
  userId: "user_a",
  sessionId: "sess_a",
  orgId: "org_a",
  orgRole: "member",
  orgPermissions: RolePermissions.member,
});
const key = apiKeyAuth({ apiKeyId: "key_1", orgId: "org_a", scopes: ["org:read"] });

describe("constructors", () => {
  it("drops org role and permissions when no organization is active", () => {
    const auth = sessionAuth({
      userId: "user_a",
      sessionId: "sess_a",
      orgId: null,
      orgRole: "owner",
      orgPermissions: ["org:delete"],
    });
    expect(auth).toMatchObject({ orgId: null, orgRole: null, orgPermissions: [] });
    expect(hasPermission(auth, "org:delete")).toBe(false);
  });

  it("gives an API key no user, no role and only its scopes", () => {
    expect(key).toMatchObject({
      userId: null,
      sessionId: null,
      orgRole: null,
      orgPermissions: ["org:read"],
      authMethod: "api_key",
      apiKeyId: "key_1",
    });
  });
});

describe("guards", () => {
  it("keeps requireUserId working for sessions and refuses keys and anonymous callers", () => {
    expect(as(signedIn)(requireUserId)).toMatchObject({ value: "user_a" });
    expect(as(key)(requireUserId)).toMatchObject({
      cause: { error: { _tag: "UnauthorizedError" } },
    });
    expect(as(anonymous)(requireUserId)).toMatchObject({
      cause: { error: { _tag: "UnauthorizedError" } },
    });
  });

  it("requireOrg: UNAUTHENTICATED signed out, FORBIDDEN without an active org", () => {
    expect(as(anonymous)(requireOrg)).toMatchObject({
      cause: { error: { _tag: "UnauthorizedError" } },
    });
    expect(as(signedIn)(requireOrg)).toMatchObject({
      cause: { error: { _tag: "ForbiddenError", reason: "forbidden", message: "Forbidden" } },
    });
    expect(as(member)(requireOrg)).toMatchObject({
      value: { orgId: "org_a", orgRole: "member", userId: "user_a", authMethod: "session" },
    });
    expect(as(key)(requireOrg)).toMatchObject({
      value: { orgId: "org_a", userId: null, authMethod: "api_key", apiKeyId: "key_1" },
    });
  });

  it("requirePermission: FORBIDDEN when the permission is missing", () => {
    expect(as(member)(requirePermission("billing:manage"))).toMatchObject({
      cause: { error: { _tag: "ForbiddenError" } },
    });
    expect(Exit.isSuccess(as(member)(requirePermission("org:read")))).toBe(true);
    expect(as(anonymous)(requirePermission("org:read"))).toMatchObject({
      cause: { error: { _tag: "UnauthorizedError" } },
    });
  });

  it("never names the permission or org in the client-facing message", () => {
    const exit = as(member)(requirePermission("billing:manage"));
    expect(JSON.stringify(Exit.isFailure(exit) ? exit.cause : null)).not.toContain(
      'message":"billing',
    );
    if (Exit.isFailure(exit) && exit.cause._tag === "Fail") {
      expect(exit.cause.error.message).toBe("Forbidden");
    }
  });
});

describe("roles and permissions", () => {
  it("gives owner and admin billing:manage, and members neither billing nor keys", () => {
    expect(RolePermissions.owner).toContain("billing:manage");
    expect(RolePermissions.admin).toContain("billing:manage");
    expect(RolePermissions.member).not.toContain("billing:manage");
    expect(RolePermissions.member).not.toContain("api_keys:manage");
    expect(RolePermissions.admin).not.toContain("org:delete");
  });

  it("maps Clerk role keys with and without the org: prefix", () => {
    expect(roleFromClerk("org:admin")).toBe("admin");
    expect(roleFromClerk("admin")).toBe("admin");
    expect(roleFromClerk("org:owner")).toBe("owner");
    expect(roleFromClerk("org:member")).toBe("member");
    expect(roleFromClerk("org:superuser")).toBeNull();
    expect(roleFromClerk("constructor")).toBeNull();
    expect(roleFromClerk("__proto__")).toBeNull();
    expect(roleFromClerk(undefined)).toBeNull();
  });

  it("maps custom and system permission claims, dropping anything unknown", () => {
    expect(permissionFromClerk("org:billing:manage")).toBe("billing:manage");
    expect(permissionFromClerk("org:sys_memberships:manage")).toBe("members:manage");
    expect(permissionFromClerk("billing:manage")).toBeNull();
    expect(permissionFromClerk("org:everything")).toBeNull();
    expect(permissionFromClerk("org:toString")).toBeNull();
    expect(permissionsFor("member", ["org:billing:manage", "org:nope"])).toEqual([
      "org:read",
      "members:read",
      "billing:manage",
    ]);
  });

  it("never lets an API key mint keys or delete the organization", () => {
    for (const permission of NonDelegablePermissions) {
      expect(ApiKeyScopes).not.toContain(permission);
    }
    expect(ApiKeyScopes.length).toBe(Permissions.length - NonDelegablePermissions.length);
  });
});
