import { captureKeyScreen, expect, flow, showResult, test } from "@repo/e2e";

// `application/json` keeps Yoga on the legacy GraphQL-over-HTTP mapping, where a
// validation error is still HTTP 200 with an `errors` array.
const headers = { accept: "application/json", "content-type": "application/json" };

test.describe("GraphQL endpoint", () => {
  test(
    "health answers ok without a database",
    flow("graphql-health"),
    async ({ page, request }, testInfo) => {
      const res = await request.post("/api/graphql", {
        headers,
        data: { query: "{ health { ok service } }" },
      });

      expect(res.status()).toBe(200);
      const body = (await res.json()) as { data?: unknown; errors?: unknown };
      expect(body.errors).toBeUndefined();
      expect(body.data).toEqual({ health: { ok: true, service: "habitual" } });

      await showResult(page, "POST /api/graphql { health { ok service } } → 200", body);
      await captureKeyScreen(page, testInfo, "response");
    },
  );

  test(
    "an invalid query is a GraphQL error on HTTP 200, not a 5xx",
    flow("graphql-validation"),
    async ({ page, request, e2eErrors }, testInfo) => {
      const res = await request.post("/api/graphql", {
        headers,
        data: { query: "{ health { notAField } }" },
      });

      expect(res.status()).toBe(200);
      const body = (await res.json()) as {
        data?: unknown;
        errors?: ReadonlyArray<{ message: string }>;
      };
      expect(body.data).toBeUndefined();
      expect(body.errors?.[0]?.message).toContain("notAField");
      expect(e2eErrors.problems()).toEqual([]);

      await showResult(page, "POST /api/graphql { health { notAField } } → 200 + errors", body);
      await captureKeyScreen(page, testInfo, "response");
    },
  );
});
