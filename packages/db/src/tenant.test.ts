import { Effect, Exit } from "effect";
import { describe, expect, it } from "vitest";
import {
  CurrentTenant,
  makeTenant,
  MAX_TENANT_ID_LENGTH,
  provideTenant,
  requireTenant,
  type Tenant,
} from "./tenant";

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runSyncExit(effect);

describe("makeTenant", () => {
  it("accepts a well-formed user or org tenant", () => {
    expect(Exit.isSuccess(run(makeTenant({ tenantId: "user_2abc", kind: "user" })))).toBe(true);
    expect(Exit.isSuccess(run(makeTenant({ tenantId: "org_2abc", kind: "org" })))).toBe(true);
  });

  it.each([
    ["an empty id", { tenantId: "", kind: "user" }],
    ["a padded id", { tenantId: " user_2abc", kind: "user" }],
    ["a control character", { tenantId: "user\u0007", kind: "user" }],
    ["an oversized id", { tenantId: "x".repeat(MAX_TENANT_ID_LENGTH + 1), kind: "user" }],
    ["an unknown kind", { tenantId: "user_2abc", kind: "team" }],
    ["a non-string id", { tenantId: 42, kind: "user" }],
    ["an array", ["user_2abc", "user"]],
    ["null", null],
  ])("refuses %s as forbidden", (_label, value) => {
    const exit = run(makeTenant(value));
    expect(exit).toMatchObject({ _tag: "Failure" });
    if (Exit.isFailure(exit)) {
      expect(exit.cause).toMatchObject({ error: { _tag: "TenantError", reason: "forbidden" } });
    }
  });

  it("accepts an id at exactly the length bound", () => {
    const tenantId = "x".repeat(MAX_TENANT_ID_LENGTH);
    expect(Exit.isSuccess(run(makeTenant({ tenantId, kind: "user" })))).toBe(true);
  });
});

describe("requireTenant", () => {
  const alice: Tenant = { tenantId: "user_alice", kind: "user" };

  it("fails closed with unauthenticated when nothing provided a tenant", () => {
    const exit = run(requireTenant() as Effect.Effect<Tenant, unknown>);
    expect(exit).toMatchObject({ cause: { error: { reason: "unauthenticated" } } });
  });

  it("returns the provided tenant", () => {
    expect(run(provideTenant(requireTenant(), alice))).toMatchObject({ value: alice });
  });

  it("refuses a kind the data is not owned by", () => {
    const exit = run(provideTenant(requireTenant(["org"]), alice));
    expect(exit).toMatchObject({ cause: { error: { reason: "forbidden" } } });
  });

  it("re-validates a tenant provided without going through provideTenant", () => {
    const exit = run(
      Effect.provideService(requireTenant(), CurrentTenant, { tenantId: "", kind: "user" }),
    );
    expect(exit).toMatchObject({ cause: { error: { reason: "forbidden" } } });
  });

  it("lets provideTenant refuse a malformed tenant before the program runs", () => {
    let ran = false;
    const exit = run(
      provideTenant(
        Effect.sync(() => {
          ran = true;
        }),
        { tenantId: "user_alice\n", kind: "user" },
      ),
    );
    expect(Exit.isFailure(exit)).toBe(true);
    expect(ran).toBe(false);
  });

  it("supports data-last provideTenant", () => {
    expect(run(requireTenant().pipe(provideTenant(alice)))).toMatchObject({ value: alice });
  });
});
