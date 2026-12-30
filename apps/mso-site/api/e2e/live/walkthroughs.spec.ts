/**
 * Visual walkthroughs for PR review. Videos are renamed into
 * /opt/cursor/artifacts/mso-site-*.mp4 after the run.
 */
import { uiFor, type Locale } from "@mso-site/core/content";
import type { Page } from "@playwright/test";
import { contactForm, fillEnquiry } from "../support/contact-form";
import { declineAnalytics, expect, isMobile, point, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

const homePath = (locale: Locale) => (locale === "en" ? "/" : `/${locale}`);

/** Wait until the hero pit has dropped its toys (not an empty pink panel). */
const waitForHeroToys = async (page: Page) => {
  // Hero is the first section; toys start `visibility: hidden` until the drop loads.
  const toys = page.locator("main section").first().locator("[data-toy]");
  await expect(toys.first()).toHaveCSS("visibility", "visible", { timeout: 8_000 });
  // Several toys should be on screen once the drop recording starts — not just one.
  await expect
    .poll(
      async () =>
        toys.evaluateAll(
          (nodes) => nodes.filter((node) => getComputedStyle(node).visibility === "visible").length,
        ),
      { timeout: 8_000 },
    )
    .toBeGreaterThanOrEqual(4);
  // Let the fall settle so the recording shows a filled panel, not mid-drop blanks.
  await page.waitForTimeout(1_200);
};

for (const locale of ["en", "fr", "es", "zh"] as const) {
  test(`home walkthrough ${locale}`, async ({ page }) => {
    const ui = uiFor(locale);
    await page.goto(homePath(locale), { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ui.hero.headline);
    await waitForHeroToys(page);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 280) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 180));
      }
      window.scrollTo(0, 0);
    });
    if (isMobile(page)) {
      await point(page.locator("summary", { hasText: ui.shell.menu }));
      await expect(page.getByRole("navigation", { name: ui.languageSwitcher.label })).toBeVisible();
      await page.waitForTimeout(500);
    } else {
      await expect(page.getByRole("navigation", { name: ui.languageSwitcher.label })).toBeVisible();
      await page.waitForTimeout(400);
    }
  });
}

test("language switcher walkthrough", async ({ page, expectedProblems }) => {
  expectedProblems.push(/status of 404/);
  await page.goto("/es/services/mobile-apps?ref=video");
  const es = uiFor("es");
  if (isMobile(page)) await point(page.locator("summary", { hasText: es.shell.menu }));
  await point(
    page
      .getByRole("navigation", { name: es.languageSwitcher.label })
      .locator("visible=true")
      .getByRole("link", { name: "Français" }),
  );
  await expect(page).toHaveURL(/\/fr\/services\/mobile-apps/);
  await page.waitForTimeout(600);
  const fr = uiFor("fr");
  if (isMobile(page)) await point(page.locator("summary", { hasText: fr.shell.menu }));
  await point(
    page
      .getByRole("navigation", { name: fr.languageSwitcher.label })
      .locator("visible=true")
      .getByRole("link", { name: "English" }),
  );
  await expect(page).toHaveURL(/\/services\/mobile-apps/);
  await page.waitForTimeout(500);
});

for (const locale of ["fr", "es", "zh"] as const) {
  test(`contact walkthrough ${locale}`, async ({ page }) => {
    test.setTimeout(90_000);
    const ui = uiFor(locale);
    await page.goto(`/${locale}/contact`);
    await page.evaluate(() => window.scrollBy(0, 200));
    await page.waitForTimeout(300);
    await fillEnquiry(page, undefined, locale);
    await point(contactForm(page, locale).send);
    const thanks = ui.contact.done.thanks("Thandi Nkosi");
    await expect(page.getByRole("heading", { name: thanks })).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(800);
  });
}
