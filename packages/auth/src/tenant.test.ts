import { CurrentTenant, requireTenant } from "@repo/db/tenant";
import { Effect, Exit } from "effect";
import { describe, expect, it } from "vitest";
import { type AuthContext, CurrentUser } from "./context";
import { resolveTenant, resolveUserTenant, withTenant, withUserTenant } from "./tenant";

const asCaller =
  (auth: AuthContext) =>
  <A, E>(effect: Effect.Effect<A, E, CurrentUser>) =>
    Effect.runSyncExit(Effect.provideService(effect, CurrentUser, auth));

const alice = asCaller({ userId: "user_alice", sessionId: "sess_alice" });
const anonymous = asCaller({ userId: null, sessionId: null });

describe("tenant resolution", () => {
  it("resolves a signed-in user to a user tenant with the same id requireUserId returns", () => {
    expect(alice(resolveUserTenant)).toMatchObject({
      value: { tenantId: "user_alice", kind: "user" },
    });
    expect(alice(resolveTenant)).toMatchObject({ value: { tenantId: "user_alice", kind: "user" } });
  });

  it("fails an anonymous caller as unauthenticated", () => {
    for (const resolve of [resolveTenant, resolveUserTenant]) {
      expect(anonymous(resolve)).toMatchObject({ cause: { error: { _tag: "UnauthorizedError" } } });
    }
  });

  it("treats an empty user id as anonymous rather than as a tenant", () => {
    const exit = asCaller({ userId: "", sessionId: null })(resolveUserTenant);
    expect(Exit.isFailure(exit)).toBe(true);
  });
});

describe("withTenant / withUserTenant", () => {
  it("provides the resolved tenant to the wrapped program", () => {
    for (const wrap of [withTenant, withUserTenant]) {
      expect(alice(wrap(requireTenant()))).toMatchObject({
        value: { tenantId: "user_alice", kind: "user" },
      });
    }
  });

  it("does not run the wrapped program for an anonymous caller", () => {
    let ran = false;
    const exit = anonymous(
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
    const exit = asCaller({ userId: " user_alice", sessionId: null })(
      withUserTenant(requireTenant()),
    );
    expect(exit).toMatchObject({ cause: { error: { _tag: "TenantError", reason: "forbidden" } } });
  });
});
