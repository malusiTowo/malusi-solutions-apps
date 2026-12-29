import { type Locator, type Page, test as base } from "@playwright/test";
import { showPointer } from "./pointer";

/** Turnstile's script, reduced to its contract: it hands over a token once rendered. */
const fakeTurnstile = `window.turnstile = {
  render: (element, options) => {
    element.textContent = "Spam check passed (test)";
    setTimeout(() => options.callback("test-token"), 50);
    return "widget";
  },
  remove: () => {},
};`;

interface Fixtures {
  /** Patterns for problems a test causes on purpose. Any other problem fails it. */
  readonly expectedProblems: RegExp[];
  /** Requests to the analytics host, which is never really contacted. */
  readonly analyticsRequests: string[];
}

/**
 * The shared rule for every flow: no console error, no uncaught exception and no 5xx
 * response, unless the test says it expects one. Kept apart from the specs so that it
 * can be swapped for the shared `@repo/e2e` harness once that lands.
 */
export const test = base.extend<Fixtures>({
  // oxlint-disable-next-line no-empty-pattern -- Playwright requires the destructuring.
  expectedProblems: async ({}, use) => use([]),
  // oxlint-disable-next-line no-empty-pattern -- as above.
  analyticsRequests: async ({}, use) => use([]),
  page: async ({ page, expectedProblems, analyticsRequests }, use, testInfo) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`uncaught: ${error.message}`));
    page.on("response", (response) => {
      if (response.status() >= 500) problems.push(`${response.status()}: ${response.url()}`);
    });
    await page.addInitScript(showPointer);
    // A different address for each test, so they don't share a rate limit.
    await page.route("**/api/contact", (route) =>
      route.continue({
        headers: { ...route.request().headers(), "x-forwarded-for": testInfo.testId },
      }),
    );
    await page.route("https://challenges.cloudflare.com/**", (route) =>
      route.fulfill({ contentType: "text/javascript", body: fakeTurnstile }),
    );
    await page.route("https://*.posthog.com/**", (route) => {
      analyticsRequests.push(route.request().url());
      return route.fulfill({ contentType: "text/javascript", body: "" });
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

export const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 900;

/** The main navigation, opened first on a phone. */
export const mainMenu = async (page: Page) => {
  if (isMobile(page)) await point(page.locator("summary", { hasText: "Menu" }));
  return page.getByRole("banner").getByRole("navigation", { name: "Main" });
};

/** Answer the analytics question before the page loads, so it stays out of the way. */
export const declineAnalytics = (page: Page) =>
  page.addInitScript(() => localStorage.setItem("analytics-choice", "denied"));
