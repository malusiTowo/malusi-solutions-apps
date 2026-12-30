import { declineAnalytics, expect, point, site, test } from "../support/test";

test("loads no analytics until a visitor agrees, and forgets when they change their mind", async ({
  page,
  analyticsRequests,
}) => {
  await page.goto("/");
  const question = page.getByRole("region", { name: "Analytics" });
  await expect(question).toBeVisible();
  expect(analyticsRequests).toEqual([]);

  await point(question.getByRole("button", { name: "Yes, count me" }));
  await expect(question).toBeHidden();
  await expect.poll(() => analyticsRequests.length).toBeGreaterThan(0);

  await point(page.getByRole("button", { name: "Analytics choice" }));
  await point(question.getByRole("button", { name: "No thanks" }));
  await page.reload();
  const seen = analyticsRequests.length;
  await page.goto(`/${site.categories[0]?.slug}`);
  await expect(question).toBeHidden();
  expect(analyticsRequests).toHaveLength(seen);
});

test("keeps working when analytics is blocked", async ({ page, expectedProblems }) => {
  expectedProblems.push(/ERR_BLOCKED_BY_CLIENT/);
  await page.route("https://*.posthog.com/**", (route) => route.abort("blockedbyclient"));
  await page.goto("/");
  await point(page.getByRole("button", { name: "Yes, count me" }));
  await point(page.getByRole("button", { name: "Next sleeve" }));
  await expect(page.locator("li[data-front]")).toHaveCount(1);
});

test("reports an unexpected error without saying whose it was", async ({
  page,
  errorReports,
  expectedProblems,
}) => {
  expectedProblems.push(/broken on purpose/);
  await declineAnalytics(page);
  await page.goto("/?email=visitor@example.test");
  await point(page.getByRole("button", { name: "Next sleeve" }));
  await page.waitForLoadState("networkidle");
  expect(errorReports).toEqual([]);
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("broken on purpose");
    });
  });
  await expect.poll(() => errorReports.join()).toContain("broken on purpose");
  const reports = errorReports.join();
  expect(reports).toContain('"environment":"production"');
  expect(reports).not.toContain("visitor@example.test");
  expect(reports).not.toContain("breadcrumbs");
  expect(reports).not.toContain("User-Agent");
});

test("reports an error from before the reporting itself has loaded", async ({
  page,
  errorReports,
  expectedProblems,
}) => {
  expectedProblems.push(/broken early/);
  await declineAnalytics(page);
  await page.addInitScript(() =>
    window.addEventListener("load", () => {
      throw new Error("broken early");
    }),
  );
  await page.goto("/");
  await expect.poll(() => errorReports.join()).toContain("broken early");
});

test("shows a way back when a page breaks, and reports what broke", async ({
  page,
  errorReports,
  expectedProblems,
}) => {
  expectedProblems.push(/sleeve jammed/);
  await declineAnalytics(page);
  await page.goto("/");
  // The carousel asks for a sleeve's side each time it draws, so this breaks a redraw.
  await page.evaluate(() => {
    const real = Math.sign;
    let failures = 2;
    Math.sign = (value) => {
      if (failures-- > 0) throw new Error("sleeve jammed");
      return real(value);
    };
  });
  await point(page.getByRole("button", { name: "Next sleeve" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The needle skipped.");
  await expect.poll(() => errorReports.join()).toContain("sleeve jammed");

  await point(page.getByRole("button", { name: "Try again" }));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(site.profile.name);
});
