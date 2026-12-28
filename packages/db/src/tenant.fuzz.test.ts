import { Effect, Exit } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeTenant, MAX_TENANT_ID_LENGTH, TenantKinds } from "./tenant";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** The acceptance rule, restated independently of the schema that implements it. */
const isWellFormed = (id: string): boolean =>
  id.length > 0 &&
  id.length <= MAX_TENANT_ID_LENGTH &&
  id.trim() === id &&
  // oxlint-disable-next-line no-control-regex
  !/[\u0000-\u001F\u007F]/.test(id);

const ids = fc.oneof(
  fc.string(),
  fc.string({ unit: "grapheme" }),
  fc.string({ unit: "binary" }),
  fc.string({ minLength: MAX_TENANT_ID_LENGTH - 2, maxLength: MAX_TENANT_ID_LENGTH + 2 }),
  fc.constantFrom("' OR '1'='1", "user_a; drop table habits; --", "%", "_", "\\", "user_a\u0000"),
);

describe("makeTenant (fuzz)", () => {
  it("accepts exactly the well-formed ids, and returns them unchanged", () => {
    fc.assert(
      fc.property(ids, fc.constantFrom(...TenantKinds), (tenantId, kind) => {
        const exit = Effect.runSyncExit(makeTenant({ tenantId, kind }));
        expect(Exit.isSuccess(exit)).toBe(isWellFormed(tenantId));
        if (Exit.isSuccess(exit)) expect(exit.value).toEqual({ tenantId, kind });
      }),
    );
  });

  it("fails cleanly, never with a defect, on arbitrary input", () => {
    fc.assert(
      fc.property(fc.anything({ withNullPrototype: true, withBigInt: true }), (value) => {
        const exit = Effect.runSyncExit(makeTenant(value));
        if (Exit.isFailure(exit)) expect(exit.cause._tag).toBe("Fail");
      }),
    );
  });
});
