import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { jsLiteral } from "./index";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

describe("jsLiteral under arbitrary strings", () => {
  it("round-trips without emitting script-breaking characters", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "binary" }), (value) => {
        const literal = jsLiteral(value);
        expect(literal).not.toMatch(/[<>/\u2028\u2029]/);
        expect(JSON.parse(literal)).toBe(value);
      }),
    );
  });
});
