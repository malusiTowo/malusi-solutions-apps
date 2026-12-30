import type { Page } from "@playwright/test";
import { declineAnalytics, expect, overflow, site, test } from "../support/test";

/** Desktop widths where the name used to break mid-word next to the link list. */
const WIDTHS = [1024, 1280, 1440] as const;

/**
 * Each word of the footer's name, and how many lines it occupies. A mid-word break
 * shows up as a word spanning more than one line. (CSS Modules hash `.name`, so target
 * the footer's name paragraph by structure.)
 */
const nameWords = (page: Page) =>
  page
    .getByRole("contentinfo")
    .locator("> p")
    .evaluate((element) => {
      const text = element.firstChild;
      if (!(text instanceof Text) || element.textContent == null) return [];
      const range = document.createRange();
      let offset = 0;
      return element.textContent.split(/(\s+)/).flatMap((part) => {
        const start = offset;
        offset += part.length;
        if (/^\s*$/.test(part)) return [];
        range.setStart(text, start);
        range.setEnd(text, start + part.length);
        const tops = [...new Set([...range.getClientRects()].map((box) => Math.round(box.top)))];
        return [{ word: part, lines: tops.length }];
      });
    });

const showAnalyticsChoice = async (page: Page, show: boolean) => {
  await page.evaluate((visible) => {
    const item = [...document.querySelectorAll("footer li")].find((entry) =>
      entry.textContent?.includes("Analytics choice"),
    );
    if (item instanceof HTMLElement) item.hidden = !visible;
  }, show);
};

test.describe("footer name", () => {
  test.beforeEach(({ page }) => declineAnalytics(page));

  for (const width of WIDTHS) {
    for (const withAnalytics of [true, false]) {
      const label = withAnalytics ? "with Analytics choice" : "without Analytics choice";

      test(`${width}px ${label}: keeps every word whole on home, a category and 404`, async ({
        page,
        expectedProblems,
      }, testInfo) => {
        test.skip(testInfo.project.name !== "desktop", "desktop widths only");
        // The 404 path is intentional; the browser still logs the failed document load.
        expectedProblems.push(/status of 404/);
        await page.setViewportSize({ width, height: 800 });

        for (const path of ["/", `/${site.categories[0]?.slug}`, "/not-a-real-page"]) {
          await page.goto(path);
          await page.evaluate(() => document.fonts.ready);
          await showAnalyticsChoice(page, withAnalytics);

          const words = await nameWords(page);
          expect(words.map(({ word }) => word).join(" ")).toBe(site.profile.name);
          for (const { word, lines } of words) {
            expect(lines, `"${word}" at ${width}px on ${path}`).toBe(1);
          }
          expect(await overflow(page)).toBe(0);
        }
      });
    }
  }

  test("does not scroll sideways from 320 to 1920", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "width sweep on one project");
    await page.goto("/");
    for (const width of [320, 390, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await overflow(page), `${width}px`).toBe(0);
    }
  });
});
