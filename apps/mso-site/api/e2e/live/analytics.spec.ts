import { expect, point, test } from "../support/test";

test("loads analytics only after a yes, and stops after a no", async ({
  page,
  analyticsRequests,
}) => {
  await page.goto("/");
  const question = page.getByRole("region", { name: "Analytics" });
  await expect(question).toBeVisible();
  await page.waitForTimeout(500);
  expect(analyticsRequests).toEqual([]);

  await point(question.getByRole("button", { name: "Yes, count me" }));
  await expect(question).toBeHidden();
  await expect.poll(() => analyticsRequests.length).toBeGreaterThan(0);

  await point(page.getByRole("button", { name: "Analytics choice" }));
  await point(question.getByRole("button", { name: "No thanks" }));
  await page.waitForTimeout(500);
  await page.reload();
  await expect(question).toBeHidden();
  const before = analyticsRequests.length;
  await point(page.getByRole("main").getByRole("link", { name: "Start a project" }).first());
  await page.waitForTimeout(4000);
  expect(analyticsRequests).toHaveLength(before);
});
