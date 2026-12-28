import { captureKeyScreen, expect, flow, test } from "@repo/e2e";

// Without Clerk keys the auth pages render `AuthNotConfigured`, which keeps
// this pilot independent of any Clerk instance.
const FALLBACK = "Sign-in isn't set up here yet";

test.describe("auth pages without Clerk", () => {
  test(
    "Get started opens sign-up, and Back to Habitual returns home",
    flow("signup-nav"),
    async ({ page }, testInfo) => {
      await page.goto("/");
      await page.getByRole("link", { name: "Get started" }).click();

      await expect(page).toHaveURL(/\/sign-up$/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Create your account");
      await expect(page.getByText(FALLBACK)).toBeVisible();
      await captureKeyScreen(page, testInfo, "fallback");

      await page.getByRole("link", { name: "Back to Habitual" }).click();
      await expect(page).toHaveURL(/\/$/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Build habits that actually stick.",
      );
    },
  );

  test(
    "I already have an account opens sign-in with the same fallback",
    flow("signin-nav"),
    async ({ page }, testInfo) => {
      await page.goto("/");
      await page.getByRole("link", { name: "I already have an account" }).click();

      await expect(page).toHaveURL(/\/sign-in$/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome back");
      await expect(page.getByText(FALLBACK)).toBeVisible();
      await captureKeyScreen(page, testInfo, "fallback");
    },
  );
});
