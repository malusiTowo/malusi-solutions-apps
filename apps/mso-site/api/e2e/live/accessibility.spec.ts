import { declineAnalytics, expect, isMobile, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

test("the keyboard reaches the content, and the menu closes with Escape", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  if (!isMobile(page)) return;
  const menu = page.locator("summary", { hasText: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();
});

test("nothing on the home page shifts as it loads", async ({ page }) => {
  await page.addInitScript(() => {
    const seen = window as unknown as { shift: number };
    seen.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        seen.shift += (entry as PerformanceEntry & { value: number }).value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await expect(page.locator("[data-toy]").first()).toHaveCSS("visibility", "visible");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(
    0.02,
  );
});

test.describe("the toys", () => {
  const position = '[data-toy="ring"]';

  test("stop moving while they are off screen", async ({ page }) => {
    await page.goto("/");
    const toy = page.locator(position).first();
    await expect(toy).toHaveCSS("visibility", "visible");
    // Straight past the falling toys, before they can settle.
    await page.evaluate(() => window.scrollTo({ top: 4000, behavior: "instant" }));
    await page.waitForTimeout(300);
    const place = () => toy.evaluate((node) => getComputedStyle(node).transform);
    const before = await place();
    await page.waitForTimeout(600);
    expect(await place()).toBe(before);
    // Back in view, the fall carries on from where it stopped.
    await toy.scrollIntoViewIfNeeded();
    await expect.poll(place).not.toBe(before);
  });

  test("are a still picture when motion is reduced, with no physics loaded", async ({ page }) => {
    const scripts: string[] = [];
    page.on("response", async (response) => {
      if (!response.url().includes("/_next/static/chunks/")) return;
      scripts.push(await response.text().catch(() => ""));
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(1500);
    await expect(page.locator(position).first()).toBeHidden();
    await expect(page.locator('[class*="still"]').first()).toBeVisible();
    expect(scripts.length).toBeGreaterThan(3);
    expect(scripts.filter((script) => script.includes("frictionAir"))).toEqual([]);
  });
});
