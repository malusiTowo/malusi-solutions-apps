import { declineAnalytics, expect, point, site, test } from "../support/test";

const [first] = site.categories;
const slug = first?.slug ?? "";

test.beforeEach(({ page }) => declineAnalytics(page));

test("helps someone who follows a broken link", async ({ page, expectedProblems }) => {
  expectedProblems.push(/status of 404/);
  const response = await page.goto("/not-a-real-page");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Not in this crate.");
  await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);

  await point(page.getByRole("navigation", { name: "Categories" }).getByRole("link").first());
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(first?.title ?? "");
  await page.goto("/not-a-real-page");
  await point(page.getByRole("link", { name: "home page" }));
  await expect(page).toHaveURL("/");
});

test("answers 404 for addresses that only look like a page", async ({ request }) => {
  for (const path of [
    `/${slug.toUpperCase()}`,
    `/${slug}/extra`,
    `/${slug}%20`,
    `/${slug}/%E0%A4%A`,
    `/%2e%2e%2f${slug}`,
    "/__proto__",
    "/constructor",
    "/%F0%9F%8E%B5",
    "/%3Cscript%3Ealert(1)%3C%2Fscript%3E",
    "/prototype",
    "/prototype/crate",
    "/api/graphql",
  ]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
});

// `next start` answers this one before any page of ours runs, as a bare 500 because an App
// Router site has no 400 page. What matters here is that it gives nothing away.
test("reveals nothing about an address that cannot be decoded", async ({ request }) => {
  const response = await request.get("/%E0%A4%A");
  expect(response.ok()).toBe(false);
  expect(await response.text()).toMatch(/^(Bad Request|Internal Server Error)$/);
});

test("sends a trailing slash to the one true address", async ({ request }) => {
  const response = await request.get(`/${slug}/`, { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe(`/${slug}`);
});
