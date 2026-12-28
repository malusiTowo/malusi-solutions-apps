import { CurrentTenant, requireTenant } from "@repo/db/tenant";
import { Effect, Exit } from "effect";
import { describe, expect, it } from "vitest";
import { anonymous, apiKeyAuth, type AuthContext, CurrentUser, sessionAuth } from "./context";
import {
  resolveOrgTenant,
  resolveTenant,
  resolveUserTenant,
  withOrgTenant,
  withTenant,
  withUserTenant,
} from "./tenant";

const asCaller =
  (auth: AuthContext) =>
  <A, E>(effect: Effect.Effect<A, E, CurrentUser>) =>
    Effect.runSyncExit(Effect.provideService(effect, CurrentUser, auth));

const alice = asCaller(sessionAuth({ userId: "user_alice", sessionId: "sess_alice" }));
const aliceInAcme = asCaller(
  sessionAuth({
    userId: "user_alice",
    sessionId: "sess_alice",
    orgId: "org_acme",
    orgRole: "member",
    orgPermissions: ["org:read"],
  }),
);
const acmeKey = asCaller(
  apiKeyAuth({ apiKeyId: "key_1", orgId: "org_acme", scopes: ["org:read"] }),
);
const nobody = asCaller(anonymous);

describe("tenant resolution", () => {
  it("resolves a signed-in user to a user tenant with the same id requireUserId returns", () => {
    expect(alice(resolveUserTenant)).toMatchObject({
      value: { tenantId: "user_alice", kind: "user" },
    });
    expect(alice(resolveTenant)).toMatchObject({ value: { tenantId: "user_alice", kind: "user" } });
  });

  it("resolves an active organization to an org tenant", () => {
    expect(aliceInAcme(resolveTenant)).toMatchObject({
      value: { tenantId: "org_acme", kind: "org" },
    });
    expect(aliceInAcme(resolveOrgTenant)).toMatchObject({
      value: { tenantId: "org_acme", kind: "org" },
    });
  });

  it("keeps user-owned data user-scoped while an organization is active", () => {
    expect(aliceInAcme(resolveUserTenant)).toMatchObject({
      value: { tenantId: "user_alice", kind: "user" },
    });
  });

  it("resolves an API key to its organization, and never to a user", () => {
    expect(acmeKey(resolveTenant)).toMatchObject({ value: { tenantId: "org_acme", kind: "org" } });
    expect(acmeKey(resolveUserTenant)).toMatchObject({
      cause: { error: { _tag: "UnauthorizedError" } },
    });
  });

  it("fails an anonymous caller as unauthenticated", () => {
    for (const resolve of [resolveTenant, resolveUserTenant, resolveOrgTenant]) {
      expect(nobody(resolve)).toMatchObject({ cause: { error: { _tag: "UnauthorizedError" } } });
    }
  });

  it("fails a signed-in user with no active organization as forbidden for org data", () => {
    expect(alice(resolveOrgTenant)).toMatchObject({
      cause: { error: { _tag: "ForbiddenError", reason: "forbidden" } },
    });
  });

  it("treats an empty user id as anonymous rather than as a tenant", () => {
    const exit = asCaller({ ...anonymous, userId: "" })(resolveUserTenant);
    expect(Exit.isFailure(exit)).toBe(true);
    expect(Exit.isFailure(asCaller({ ...anonymous, userId: "" })(resolveTenant))).toBe(true);
  });
});

describe("withTenant / withUserTenant / withOrgTenant", () => {
  it("provides the resolved tenant to the wrapped program", () => {
    for (const wrap of [withTenant, withUserTenant]) {
      expect(alice(wrap(requireTenant()))).toMatchObject({
        value: { tenantId: "user_alice", kind: "user" },
      });
    }
    expect(aliceInAcme(withOrgTenant(requireTenant(["org"])))).toMatchObject({
      value: { tenantId: "org_acme", kind: "org" },
    });
  });

  it("does not run the wrapped program for an anonymous caller", () => {
    let ran = false;
    const exit = nobody(
      withUserTenant(
        Effect.flatMap(CurrentTenant, () =>
          Effect.sync(() => {
            ran = true;
          }),
        ),
      ),
    );
    expect(exit).toMatchObject({ cause: { error: { _tag: "UnauthorizedError" } } });
    expect(ran).toBe(false);
  });

  it("refuses a malformed user id instead of scoping to it", () => {
    const exit = asCaller({ ...anonymous, userId: " user_alice", authMethod: "session" })(
      withUserTenant(requireTenant()),
    );
    expect(exit).toMatchObject({ cause: { error: { _tag: "TenantError", reason: "forbidden" } } });
  });

  it("refuses a malformed org id instead of scoping to it", () => {
    const exit = asCaller({
      ...anonymous,
      userId: "user_alice",
      orgId: "org\u0000x",
      authMethod: "session",
    })(withTenant(requireTenant()));
    expect(exit).toMatchObject({ cause: { error: { _tag: "TenantError", reason: "forbidden" } } });
  });
});
