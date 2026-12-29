import * as fc from "fast-check";
import { Either } from "effect";
import { describe, expect, it } from "vitest";
import { decodeClerkEvent, verifySvixSignature } from "./webhook";
import { TEST_WEBHOOK_SECRET as SECRET } from "./testing/svix";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

describe("Clerk webhook boundary", () => {
  it("never verifies a signature it did not compute", async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string(), fc.string(), (body, id, signature) => {
        const verified = verifySvixSignature({
          rawBody: body,
          headers: { id, timestamp: "1700000000", signature },
          secret: SECRET,
        });
        expect(verified).toBe(false);
      }),
    );
  });

  it("decodes any signed body without throwing", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.json(),
          fc.jsonValue().map((v) => JSON.stringify(v)),
        ),
        (body) => {
          const result = decodeClerkEvent(body, new Date());
          if (Either.isRight(result)) expect(result.right.version).toBeInstanceOf(Date);
        },
      ),
    );
  });
});
