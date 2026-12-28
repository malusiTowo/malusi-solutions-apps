import { Data } from "effect";
import * as fc from "fast-check";
import { GraphQLError } from "graphql";
import { describe, expect, it } from "vitest";
import { toGraphQLError } from "./errors";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Adversarial coverage for the masking boundary: whatever a resolver fails with,
 * the mapper must not throw, and an unclassified failure must never reach the
 * caller verbatim. `errors.test.ts` pins the individual mappings.
 */

const CLASSIFIED: Readonly<Record<string, string>> = {
  invalid_request: "BAD_USER_INPUT",
  decode: "BAD_USER_INPUT",
  unprocessable: "BAD_USER_INPUT",
  unauthenticated: "UNAUTHENTICATED",
  forbidden: "FORBIDDEN",
  not_found: "NOT_FOUND",
  conflict: "CONFLICT",
  rate_limited: "TOO_MANY_REQUESTS",
  connection: "TIMEOUT",
};

class ReasonedError extends Data.TaggedError("ReasonedError")<{
  readonly reason: unknown;
  readonly message: string;
}> {}

/** Inherited keys are the classic way a lookup table answers for keys it never declared. */
const prototypeKeys = fc.constantFrom(
  "constructor",
  "toString",
  "valueOf",
  "hasOwnProperty",
  "__proto__",
  "isPrototypeOf",
  "propertyIsEnumerable",
  "toLocaleString",
);

const unclassifiedReason = fc
  .oneof(fc.string(), prototypeKeys, fc.anything())
  .filter((reason) => typeof reason !== "string" || !Object.hasOwn(CLASSIFIED, reason));

const MASKED = "Internal server error";

describe("toGraphQLError (fuzz)", () => {
  it("never throws and always returns a GraphQLError, whatever was thrown", async () => {
    await fc.assert(
      fc.property(
        fc.anything({
          withNullPrototype: true,
          withBoxedValues: true,
          withMap: true,
          withSet: true,
          withBigInt: true,
          withDate: true,
          withTypedArray: true,
          withSparseArray: true,
          withObjectString: true,
        }),
        (thrown) => {
          expect(toGraphQLError(thrown)).toBeInstanceOf(GraphQLError);
        },
      ),
    );
  });

  it("masks every unclassified reason, so its message never reaches the caller", async () => {
    await fc.assert(
      fc.property(unclassifiedReason, fc.string({ minLength: 1 }), (reason, secret) => {
        const mapped = toGraphQLError(new ReasonedError({ reason, message: `SQL: ${secret}` }));
        expect(mapped.message).toBe(MASKED);
        expect(mapped.extensions.code).toBe("INTERNAL_SERVER_ERROR");
        // Yoga masks only when an originalError is present.
        expect(mapped.originalError).toBeDefined();
      }),
    );
  });

  it("passes every classified reason through verbatim with its code and no originalError", async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...Object.keys(CLASSIFIED)), fc.string(), (reason, message) => {
        const mapped = toGraphQLError(new ReasonedError({ reason, message }));
        expect(mapped.message).toBe(message);
        expect(mapped.extensions.code).toBe(CLASSIFIED[reason]);
        expect(mapped.originalError).toBeUndefined();
      }),
    );
  });
});
