import { declineAnalytics, expect, overflow, point, site, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

test("visits every category by its spine, each with all of its items", async ({ page }) => {
  await page.goto(`/${site.categories.at(-1)?.slug}`);
  for (const { slug, title, description, items } of site.categories) {
    await point(
      page.getByRole("navigation", { name: "Categories" }).getByRole("link", { name: title }),
    );
    await expect(page).toHaveURL(`/${slug}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText(description)).toBeVisible();
    for (const { id, title: itemTitle } of items) {
      await expect(page.locator(`[id="${id}"]`)).toContainText(itemTitle);
    }
    await page.mouse.wheel(0, 500);
    expect(await overflow(page)).toBe(0);
  }
});

test("describes every category to search engines and link previews", async ({ page, request }) => {
  const attribute = (selector: string, name: string) => page.locator(selector).getAttribute(name);
  for (const { slug, title } of site.categories) {
    await page.goto(`/${slug}`);
    await expect(page).toHaveTitle(`${title} | ${site.profile.name}`);
    expect(await attribute('link[rel="canonical"]', "href")).toBe(`https://malusi.test/${slug}`);
    expect(await attribute('meta[name="robots"]', "content")).toBe("index, follow");
    const image = new URL((await attribute('meta[property="og:image"]', "content")) ?? "");
    const response = await request.get(image.pathname + image.search);
    expect(response.headers()["content-type"]).toBe("image/png");
  }
});
