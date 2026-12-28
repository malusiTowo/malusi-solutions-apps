import { Effect, Exit } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { makeTenant, MAX_TENANT_ID_LENGTH, TenantKinds } from "./tenant";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** Lone surrogates, found code unit by code unit rather than with the schema's regex. */
const isWellFormedUtf16 = (id: string): boolean => {
  for (let i = 0; i < id.length; i++) {
    const unit = id.charCodeAt(i);
    if (unit >= 0xdc00 && unit <= 0xdfff) return false;
    if (unit >= 0xd800 && unit <= 0xdbff) {
      const next = id.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
      i++;
    }
  }
  return true;
};

/**
 * What an accepted id must never contain, restated independently of the schema.
 * The schema rejects more than this (all of Unicode's format characters), so the
 * properties below check each direction separately rather than demanding equality.
 */
const violatesKnownRules = (id: string): boolean =>
  id.length === 0 ||
  id.length > MAX_TENANT_ID_LENGTH ||
  id.trim() !== id ||
  !isWellFormedUtf16(id) ||
  [...id].some((char) => {
    const code = char.codePointAt(0) ?? 0;
    const control = code <= 0x1f || (code >= 0x7f && code <= 0x9f);
    const invisible = [0x00ad, 0x200b, 0x200c, 0x200d, 0x2060, 0xfeff, 0x2028, 0x2029].includes(
      code,
    );
    const bidi = (code >= 0x202a && code <= 0x202e) || (code >= 0x2066 && code <= 0x2069);
    return control || invisible || bidi;
  });

/** Printable ASCII with no space: the shape of every id Clerk issues. */
const printableIds = fc.stringMatching(new RegExp(`^[\\x21-\\x7e]{1,${MAX_TENANT_ID_LENGTH}}$`));

const ids = fc.oneof(
  fc.string(),
  fc.string({ unit: "grapheme" }),
  fc.string({ unit: "binary" }),
  // Raw UTF-16 code units, so lone and reversed surrogates occur often.
  fc.string({ unit: fc.integer({ min: 0, max: 0xffff }).map((unit) => String.fromCharCode(unit)) }),
  fc.string({ minLength: MAX_TENANT_ID_LENGTH - 2, maxLength: MAX_TENANT_ID_LENGTH + 2 }),
  fc.constantFrom("' OR '1'='1", "user_a; drop table habits; --", "%", "_", "\\", "user_a\u0000"),
  // A well-formed id with one invisible, control or lone-surrogate character spliced in.
  fc
    .tuple(
      fc.stringMatching(/^[a-z_]{1,20}$/),
      fc.constantFrom(
        "\u0085",
        "\u009F",
        "\u200B",
        "\u200D",
        "\u2060",
        "\uFEFF",
        "\u202E",
        "\u00AD",
        "\uD800",
        "\uDBFF",
        "\uDC00",
        "\uDFFF",
        "\uDC00\uD800",
      ),
      fc.stringMatching(/^[a-z_]{1,20}$/),
    )
    .map(([head, invisible, tail]) => head + invisible + tail),
);

describe("makeTenant (fuzz)", () => {
  it("never accepts an id breaking a known rule, and returns accepted ids unchanged", () => {
    fc.assert(
      fc.property(ids, fc.constantFrom(...TenantKinds), (tenantId, kind) => {
        const exit = Effect.runSyncExit(makeTenant({ tenantId, kind }));
        if (violatesKnownRules(tenantId)) expect(Exit.isFailure(exit)).toBe(true);
        if (Exit.isSuccess(exit)) expect(exit.value).toEqual({ tenantId, kind });
      }),
    );
  });

  it("always accepts a printable id", () => {
    fc.assert(
      fc.property(printableIds, fc.constantFrom(...TenantKinds), (tenantId, kind) => {
        expect(Exit.isSuccess(Effect.runSyncExit(makeTenant({ tenantId, kind })))).toBe(true);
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
