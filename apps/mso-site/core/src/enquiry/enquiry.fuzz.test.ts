import { Effect, Either } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { emptyEnquiry, MESSAGE_MAX_LENGTH, validateEnquiry } from "./index";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const run = (draft: unknown) => Effect.runSync(Effect.either(validateEnquiry(draft)));

describe("validateEnquiry (fuzz)", () => {
  it("never throws, whatever it is given", async () => {
    await fc.assert(
      fc.property(fc.anything(), (draft) => {
        expect(() => run(draft)).not.toThrow();
      }),
    );
  });

  it("only accepts trimmed, single-line, bounded values", async () => {
    const text = fc.string({ unit: "binary" });
    await fc.assert(
      fc.property(text, text, text, (name, company, message) => {
        const result = run({
          ...emptyEnquiry,
          name,
          company,
          message,
          email: "person@example.com",
          consent: true,
        });
        if (Either.isLeft(result)) return;
        const enquiry = result.right;
        expect(enquiry.name).toBe(enquiry.name.trim());
        expect(enquiry.name).not.toBe("");
        expect(`${enquiry.name}${enquiry.company}`).not.toMatch(/[\r\n]/);
        expect(enquiry.message.length).toBeLessThanOrEqual(MESSAGE_MAX_LENGTH);
      }),
    );
  });
});
