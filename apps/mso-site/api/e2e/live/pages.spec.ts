import AxeBuilder from "@axe-core/playwright";
import { pages } from "../support/pages";
import { declineAnalytics, expect, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

for (const { path, heading } of pages) {
  test(`${path} is described, accessible and fits the screen`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["x-robots-tag"]).toBeUndefined();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page).toHaveTitle(/Malusi Solutions/);

    const read = (selector: string, attribute = "content") =>
      page.locator(selector).getAttribute(attribute);
    const canonical = new URL(path, "https://malusi.test").href;
    expect((await read('meta[name="description"]'))?.length).toBeGreaterThan(20);
    expect(await read('meta[name="robots"]')).toBe("index, follow");
    expect(new URL((await read('link[rel="canonical"]', "href")) ?? "").href).toBe(canonical);
    expect(await read('meta[property="og:title"]')).toBeTruthy();
    expect(await read('meta[property="og:image"]')).toBe("https://malusi.test/share.png");

    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}
