import { makeFakePayments } from "@repo/payments/testing";
import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asMember, type GraphQLHarness, makeGraphQLHarness } from "./test-graphql";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const APP = "https://habitual.test";
const payments = makeFakePayments();
let harness: GraphQLHarness;

beforeAll(async () => {
  harness = await makeGraphQLHarness({
    payments: payments.layer,
    billing: { appUrl: APP, limiter: { limit: 1_000_000 } },
    proPriceId: "price_pro",
  });
}, 60_000);
afterAll(async () => {
  await harness.dispose();
});

const admin = asMember("user_ada", "org_acme", "admin");

const url = fc.oneof(
  fc.webUrl({ withQueryParameters: true, withFragments: true }),
  fc.webUrl().map((value) => value.replace(/^https?:\/\/[^/]+/, APP)),
  fc.string({ maxLength: 300 }),
  fc.constantFrom("javascript:alert(1)", "//evil.example", `${APP}@evil.example`, ""),
);

describe("billing mutation inputs", () => {
  it("never sends a customer to a foreign origin, and never fails as a server fault", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.option(url, { nil: null }),
        fc.option(url, { nil: null }),
        async (success, cancel) => {
          payments.calls.length = 0;
          const result = await harness.execute(
            admin,
            /* GraphQL */ `
              mutation ($input: CreateCheckoutSessionInput!) {
                createCheckoutSession(input: $input) {
                  url
                }
              }
            `,
            { input: { plan: "pro", successUrl: success, cancelUrl: cancel } },
          );
          const code = result.errors?.[0]?.extensions["code"];
          expect(code).not.toBe("INTERNAL_SERVER_ERROR");
          const call = payments.calls.find((entry) => entry.operation === "createCheckoutSession");
          if (call !== undefined) {
            const input = call.input as { successUrl: string; cancelUrl: string };
            expect(new URL(input.successUrl).origin).toBe(APP);
            expect(new URL(input.cancelUrl).origin).toBe(APP);
          } else {
            expect(code).toBe("BAD_USER_INPUT");
          }
        },
      ),
      { numRuns: Math.min(Number(process.env.FUZZ_RUNS ?? 100), 200) },
    );
  }, 600_000);
});
