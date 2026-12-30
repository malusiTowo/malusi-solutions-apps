import { declineAnalytics, expect, overflow, point, site, test } from "../support/test";

test.beforeEach(async ({ page }) => {
  await declineAnalytics(page);
  await page.goto("/");
});

test("introduces Malusi and leads to every category", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(site.profile.name);
  await expect(page.getByText(site.profile.bio)).toBeVisible();

  const carousel = page.getByRole("region", { name: "Categories" });
  for (const { slug } of site.categories) {
    await expect(carousel.locator(`li a[href="/${slug}"]`)).toHaveCount(1);
  }
  expect(await overflow(page)).toBe(0);
});

test("opens a single at its place on its category's page", async ({ page }) => {
  const item = site.featured.at(-1);
  test.skip(item === undefined, "no item is featured");
  if (item === undefined) return;

  await point(page.getByRole("region", { name: "The singles" }).getByRole("link").last());
  await expect(page).toHaveURL(`/${item.categorySlug}#${item.id}`);
  await expect(page.locator(`[id="${item.id}"]`)).toBeInViewport();
  await point(page.getByRole("link", { name: /, home$/ }));
  await expect(page).toHaveURL("/");
});

test("works before, or without, JavaScript", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/");
  const [first] = site.categories;
  await page.locator(`li a[href="/${first?.slug}"]`).dispatchEvent("click");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(first?.title ?? "");
  await context.close();
});
