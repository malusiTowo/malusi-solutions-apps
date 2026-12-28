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

  it.each([
    ["NEL (C1)", "user\u0085alice"],
    ["CSI (C1)", "user\u009Balice"],
    ["APC (C1)", "user_alice\u009F"],
    ["a zero-width space", "user\u200Balice"],
    ["a zero-width non-joiner", "user\u200Calice"],
    ["a zero-width joiner", "user\u200Dalice"],
    ["a word joiner", "user\u2060alice"],
    ["a byte-order mark", "\uFEFFuser_alice"],
    ["a soft hyphen", "user\u00ADalice"],
    ["a right-to-left override", "user\u202Ealice"],
    ["a line separator", "user\u2028alice"],
    ["a paragraph separator", "user\u2029alice"],
  ])("refuses an id containing %s", (_label, tenantId) => {
    const exit = run(makeTenant({ tenantId, kind: "user" }));
    expect(exit).toMatchObject({ cause: { error: { _tag: "TenantError", reason: "forbidden" } } });
  });

  it.each([
    ["a lone high surrogate", "user_\uD800"],
    ["the last high surrogate", "user_\uDBFF"],
    ["a lone low surrogate", "user_\uDC00"],
    ["the last low surrogate", "user_\uDFFF"],
    ["a reversed pair", "user_\uDC00\uD800"],
    ["a high surrogate before ASCII", "user_\uD83Dx"],
    ["a trailing high surrogate after a valid pair", "user_\uD83D\uDE00\uD83D"],
  ])("refuses an id containing %s", (_label, tenantId) => {
    const exit = run(makeTenant({ tenantId, kind: "user" }));
    expect(exit).toMatchObject({ cause: { error: { _tag: "TenantError", reason: "forbidden" } } });
  });

  it("refuses ids that would collide as U+FFFD once encoded", () => {
    // Both encode to the same UTF-8 bytes, so accepting either would merge tenants.
    expect(Buffer.from("user_\uD800").equals(Buffer.from("user_\uDBFF"))).toBe(true);
    for (const tenantId of ["user_\uD800", "user_\uDBFF"]) {
      expect(Exit.isFailure(run(makeTenant({ tenantId, kind: "user" }))), tenantId).toBe(true);
    }
  });

  it("still accepts printable non-ASCII ids", () => {
    for (const tenantId of ["user_ålice", "org_東京", "user_😀", "user_\uD83D\uDE00", "org_𝔘"]) {
      expect(Exit.isSuccess(run(makeTenant({ tenantId, kind: "user" }))), tenantId).toBe(true);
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
