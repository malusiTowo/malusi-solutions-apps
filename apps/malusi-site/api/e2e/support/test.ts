import { buildSite } from "@malusi-site/core/content";
import { siteContentSource } from "@malusi-site/core/content/data";
import { type Locator, type Page, test as base } from "@playwright/test";
import { showPointer } from "./pointer";

/** What the pages were built from, so the specs keep passing as the content changes. */
export const site = buildSite(siteContentSource);

interface Fixtures {
  /** Patterns for problems a test causes on purpose. Any other problem fails it. */
  readonly expectedProblems: RegExp[];
  /** Addresses requested from PostHog, which is never really contacted. */
  readonly analyticsRequests: string[];
  /** Bodies sent to Sentry, which is never really contacted either. */
  readonly errorReports: string[];
}

/**
 * The rule every flow follows: no console error, no uncaught exception and no 5xx
 * response, unless the test says it expects one.
 */
export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires the destructuring.
  expectedProblems: async ({}, use) => use([]),
  // oxlint-disable-next-line no-empty-pattern -- as above.
  analyticsRequests: async ({}, use) => use([]),
  // oxlint-disable-next-line no-empty-pattern -- as above.
  errorReports: async ({}, use) => use([]),
  page: async ({ page, expectedProblems, analyticsRequests, errorReports }, use) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`uncaught: ${error.message}`));
    page.on("response", (response) => {
      if (response.status() >= 500) problems.push(`${response.status()}: ${response.url()}`);
    });
    await page.addInitScript(showPointer);
    await page.route("https://*.posthog.com/**", (route) => {
      analyticsRequests.push(route.request().url());
      return route.fulfill({ contentType: "text/javascript", body: "" });
    });
    await page.route("https://sentry.malusi.test/**", (route) => {
      errorReports.push(route.request().postData() ?? "");
      return route.fulfill({ json: {} });
    });

    await use(page);

    const unexpected = problems.filter(
      (problem) => !expectedProblems.some((pattern) => pattern.test(problem)),
    );
    base.expect(unexpected, "problems seen while the test ran").toEqual([]);
  },
});

export { expect } from "@playwright/test";

/** Move to an element before clicking it, so a recording shows where the click lands. */
export const point = async (target: Locator): Promise<void> => {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (box !== null) {
    await target.page().mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  }
  await target.click();
};

/** Drag a finger sideways across an element. */
export const swipe = async (target: Locator, distance: number): Promise<void> => {
  const box = await target.boundingBox();
  if (box === null) throw new Error("nothing to swipe");
  const session = await target.page().context().newCDPSession(target.page());
  const y = box.y + box.height / 2;
  const start = box.x + box.width / 2 - distance / 2;
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  await touch("touchStart", start);
  for (let step = 1; step <= 10; step++) await touch("touchMove", start + (distance * step) / 10);
  await touch("touchEnd");
};

/** Answer the analytics question before the page loads, so it stays out of the way. */
export const declineAnalytics = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("analytics-choice", "denied"));

export const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
