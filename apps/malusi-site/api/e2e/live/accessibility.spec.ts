import AxeBuilder from "@axe-core/playwright";
import { declineAnalytics, expect, site, test } from "../support/test";

const violations = async (page: ConstructorParameters<typeof AxeBuilder>[0]["page"]) => {
  const { violations: found } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  return found.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(" ")}`);
};

for (const path of ["/", ...site.categories.map(({ slug }) => `/${slug}`), "/not-a-real-page"]) {
  test(`${path} has no accessibility violations`, async ({ page, expectedProblems }) => {
    expectedProblems.push(/status of 404/);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(path);
    expect(await violations(page)).toEqual([]);
  });
}

test("lets a keyboard skip straight to the content", async ({ page }) => {
  await declineAnalytics(page);
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});
