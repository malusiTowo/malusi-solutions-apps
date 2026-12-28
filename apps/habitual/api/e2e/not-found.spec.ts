import { allowErrors, captureKeyScreen, expect, flow, test } from "@repo/e2e";

test.describe("unknown route", () => {
  test.use(
    allowErrors({
      kind: "console",
      pattern: "Failed to load resource: the server responded with a status of 404 (Not Found)",
      url: "/this-route-does-not-exist",
      reason: "Chrome logs the 404 of the document itself; the 404 is what this test asserts.",
    }),
  );

  test("renders the not-found page", flow("not-found"), async ({ page }, testInfo) => {
    const res = await page.goto("/this-route-does-not-exist");

    expect(res?.status()).toBe(404);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await captureKeyScreen(page, testInfo, "page");
  });
});
