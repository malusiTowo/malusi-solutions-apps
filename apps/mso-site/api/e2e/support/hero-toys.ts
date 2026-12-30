import type { Page } from "@playwright/test";
import { expect } from "./test";

/** Wait until the hero pit has dropped several toys (not an empty pink panel). */
export const waitForHeroToys = async (page: Page) => {
  // Hero is the first section; toys start `visibility: hidden` until the drop loads.
  const toys = page.locator("main section").first().locator("[data-toy]");
  await expect(toys.first()).toHaveCSS("visibility", "visible", { timeout: 8_000 });
  await expect
    .poll(
      async () =>
        toys.evaluateAll(
          (nodes) => nodes.filter((node) => getComputedStyle(node).visibility === "visible").length,
        ),
      { timeout: 8_000 },
    )
    .toBeGreaterThanOrEqual(4);
};
