import { expect, point, site, test } from "../support/test";

test("stays out of search indexes on every page", async ({ page, request, expectedProblems }) => {
  expectedProblems.push(/status of 404/);
  for (const path of ["/", `/${site.categories[0]?.slug}`, "/not-a-real-page"]) {
    const response = await page.goto(path);
    expect(response?.headers()["x-robots-tag"]).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"][content*="noindex"]').first()).toBeAttached();
  }
  expect(await (await request.get("/robots.txt")).text()).not.toContain("Sitemap");
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("<loc>");
});

test("never asks about, loads or allows analytics", async ({ page, analyticsRequests }) => {
  // Even for someone who said yes on the real site.
  await page.addInitScript(() => localStorage.setItem("analytics-choice", "granted"));
  const response = await page.goto("/");
  expect(response?.headers()["content-security-policy"]).not.toContain("posthog");
  await point(page.getByRole("button", { name: "Next sleeve" }));
  await point(page.locator("[aria-live] a"));
  await expect(page).not.toHaveURL("/");
  await expect(page.getByText("Analytics choice")).toHaveCount(0);
  expect(analyticsRequests).toEqual([]);
});
