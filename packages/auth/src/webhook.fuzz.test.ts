import * as fc from "fast-check";
import { Either, Exit } from "effect";
import { describe, expect, it } from "vitest";
import { decodeClerkEvent, receiveClerkWebhook, verifySvixSignature } from "./webhook";
import { svixSign, TEST_WEBHOOK_SECRET as SECRET } from "./testing/svix";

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

  it("only ever answers with a documented status and never runs the handler unsigned", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ maxLength: 2000 }),
        fc.boolean(),
        fc.record(
          { "svix-id": fc.string(), "svix-timestamp": fc.string(), "svix-signature": fc.string() },
          { requiredKeys: [] },
        ),
        async (body, signed, forged) => {
          let ran = false;
          const headers = signed
            ? svixSign(body)
            : Object.fromEntries(
                Object.entries(forged).filter(([, v]) => /^[\t\x20-\x7E]*$/.test(v)),
              );
          const outcome = await receiveClerkWebhook(
            new Request("http://localhost/api/webhooks/clerk", { method: "POST", body, headers }),
            {
              secret: SECRET,
              handle: async () => {
                ran = true;
                return Exit.void;
              },
            },
          );
          expect(["Rejected", "Ignored", "Processed"]).toContain(outcome._tag);
          if (!signed) expect(ran).toBe(false);
        },
      ),
    );
  });
});
