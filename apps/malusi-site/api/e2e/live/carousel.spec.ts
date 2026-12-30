import { declineAnalytics, expect, point, site, swipe, test } from "../support/test";

const { categories } = site;
const middle = Math.floor(categories.length / 2);
const titleAt = (position: number) => categories.at(position % categories.length)?.title ?? "";

test.beforeEach(async ({ page }) => {
  await declineAnalytics(page);
  await page.goto("/");
});

test("flicks through every sleeve with the buttons and comes back round", async ({ page }) => {
  const carousel = page.getByRole("region", { name: "Categories" });
  const showing = carousel.locator("[aria-live] a");
  await expect(showing).toHaveText(titleAt(middle));

  for (let step = 1; step <= categories.length; step++) {
    await point(carousel.getByRole("button", { name: "Next sleeve" }));
    await expect(showing).toHaveText(titleAt(middle + step));
    await expect(carousel.locator("li[data-front] a")).toContainText(titleAt(middle + step));
  }
  await point(carousel.getByRole("button", { name: "Previous sleeve" }));
  await expect(showing).toHaveText(titleAt(middle - 1));

  await point(showing);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titleAt(middle - 1));
});

test("brings a sleeve forward on the first click and opens it on the next", async ({ page }) => {
  const sleeve = page.locator("li a", { hasText: titleAt(middle - 1) }).first();
  // Only its outer edge shows, past the sleeve in front.
  const box = await sleeve.boundingBox();
  if (box === null) throw new Error("the sleeve has no box");
  const x = Math.max(box.x + box.width * 0.2, 12);
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y, { steps: 12 });
  await page.mouse.click(x, y);
  await expect(page.locator("li[data-front] a")).toContainText(titleAt(middle - 1));
  await expect(page).toHaveURL("/");

  await point(sleeve);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titleAt(middle - 1));
});

test("follows the keyboard", async ({ page }) => {
  const carousel = page.getByRole("region", { name: "Categories" });
  const sleeves = carousel.locator("li a");
  const front = carousel.locator("li[data-front] a");

  await sleeves.first().focus();
  await page.keyboard.press("Tab");
  await expect(sleeves.nth(1)).toBeFocused();
  await expect(front).toContainText(titleAt(1));

  await page.keyboard.press("ArrowRight");
  await expect(sleeves.nth(2)).toBeFocused();
  await expect(front).toContainText(titleAt(2));

  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(sleeves.first()).toBeFocused();
  await expect(front).toContainText(titleAt(0));

  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(titleAt(0));
});

test("follows a swipe", async ({ page, isMobile }) => {
  test.skip(!isMobile, "needs a touch screen");
  const sleeves = page.getByRole("region", { name: "Categories" }).getByRole("list");
  const front = page.locator("li[data-front] a");
  await swipe(sleeves, -160);
  await expect(front).toContainText(titleAt(middle + 1));
  await swipe(sleeves, 160);
  await swipe(sleeves, 160);
  await expect(front).toContainText(titleAt(middle - 1));
  await expect(page).toHaveURL("/");
});

test("moves without animation for people who ask for less motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const moving = () => page.evaluate(() => document.getAnimations().length);
  await point(page.getByRole("button", { name: "Next sleeve" }));
  await expect(page.locator("li[data-front] a")).toContainText(titleAt(middle + 1));
  expect(await moving()).toBe(0);
  await page.goto(`/${categories[0]?.slug}`);
  expect(await moving()).toBe(0);
});
