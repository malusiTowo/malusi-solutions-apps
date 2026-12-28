import { captureKeyScreen, expect, flow, test } from "@repo/e2e";

const CTAS = [
  { name: "Get started", href: "/sign-up" },
  { name: "I already have an account", href: "/sign-in" },
] as const;

test.describe("landing page", () => {
  test(
    "shows the hero, both calls to action and the API status card",
    flow("landing"),
    async ({ page }, testInfo) => {
      await page.goto("/");

      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Build habits that actually stick.",
      );
      for (const cta of CTAS) {
        await expect(page.getByRole("link", { name: cta.name })).toHaveAttribute("href", cta.href);
      }
      await expect(page.getByText("API status")).toBeVisible();
      await expect(page.getByText("/api/graphql")).toBeVisible();

      await captureKeyScreen(page, testInfo, "hero");
    },
  );

  test(
    "keeps the calls to action on screen without horizontal scrolling",
    flow("landing-layout"),
    async ({ page }, testInfo) => {
      await page.goto("/");

      for (const cta of CTAS) {
        await expect(page.getByRole("link", { name: cta.name })).toBeInViewport();
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, "page is wider than the viewport").toBeLessThanOrEqual(0);

      await captureKeyScreen(page, testInfo, "ctas");
    },
  );
});
