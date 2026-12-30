import { uiFor, type Locale } from "@mso-site/core/content";
import { contactForm, fillEnquiry } from "../support/contact-form";
import { outside } from "../support/deployment";
import { pages } from "../support/pages";
import { expect, point, test } from "../support/test";

test("the contact form checks answers, then shows a labelled demo confirmation", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto("/");
  await expect(page.getByRole("note")).toContainText("Private preview with placeholder content");
  await point(page.getByRole("main").getByRole("link", { name: "Start a project" }).first());
  await expect(page).toHaveURL("/contact");

  const { form, send } = contactForm(page);
  await point(send);
  await expect(form.getByRole("alert")).toHaveText("4 answers need another look.");
  await page.waitForTimeout(800);

  await fillEnquiry(page);
  await point(send);
  await expect(page.getByText("Demo: nothing was sent or saved.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: /^Thanks/ })).toHaveCount(0);
  await page.waitForTimeout(1200);
  expect(await outside()).toEqual({ emails: [], leads: [], refused: [], alerts: [] });
});

test("sends no analytics, even with a key and an earlier yes", async ({
  page,
  analyticsRequests,
}) => {
  await page.addInitScript(() => localStorage.setItem("analytics-choice", "granted"));
  const response = await page.goto("/contact");
  expect(response?.headers()["content-security-policy"]).not.toContain("posthog");
  await expect(page.getByRole("button", { name: "Analytics choice" })).toHaveCount(0);
  await fillEnquiry(page);
  await point(contactForm(page).send);
  await expect(page.getByText("Demo: nothing was sent or saved.")).toBeVisible();
  await page.waitForTimeout(3000);
  expect(analyticsRequests).toEqual([]);
});

test("the server validates in preview too", async ({ request, baseURL }) => {
  const response = await request.post("/api/contact", {
    headers: { origin: baseURL ?? "" },
    data: { name: "" },
  });
  expect(response.status()).toBe(422);
  expect(await response.json()).toMatchObject({
    status: "invalid",
    fields: { name: "name_required" },
  });
});

for (const locale of ["fr", "es", "zh"] as const) {
  test(`${locale}: demo confirmation is localised and sends nothing`, async ({ page }) => {
    test.setTimeout(90_000);
    const ui = uiFor(locale);
    await page.goto(`/${locale}/contact`);
    await fillEnquiry(page, undefined, locale as Locale);
    await point(contactForm(page, locale).send);
    await expect(page.getByRole("heading", { name: ui.contact.done.demoHeading })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(ui.contact.done.demoNotice)).toBeVisible();
    expect(await outside()).toEqual({ emails: [], leads: [], refused: [], alerts: [] });
  });
}

test("every page asks to be left out of search results", async ({ page, request }) => {
  for (const { path, heading } of pages) {
    const response = await page.goto(path);
    expect(response?.headers()["x-robots-tag"], path).toBe("noindex, nofollow");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex, nofollow",
    );
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
  }
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Allow: /");
  expect(robots).not.toContain("Sitemap");
  expect(await (await request.get("/sitemap.xml")).text()).not.toContain("<loc>");
  expect((await request.get("/api/cron/leads")).status()).toBe(404);
});
