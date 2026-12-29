import { uiFor } from "@mso-site/core/content";
import { declineAnalytics, expect, isMobile, point, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

const locales = [
  { code: "fr" as const, path: "/fr", lang: "fr" },
  { code: "es" as const, path: "/es", lang: "es" },
  { code: "zh" as const, path: "/zh", lang: "zh-Hans" },
];

for (const { code, path, lang } of locales) {
  test(`${code}: home renders localised hero and html lang`, async ({ page }) => {
    const ui = uiFor(code);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ui.hero.headline);
    await expect(page.getByRole("main")).toContainText(ui.hero.lead);
    await expect(page.getByRole("link", { name: ui.cta.startProject }).first()).toBeVisible();
    if (isMobile(page)) {
      await point(page.locator("summary", { hasText: ui.shell.menu }));
    }
    await expect(page.getByRole("navigation", { name: ui.languageSwitcher.label })).toBeVisible();
  });
}

test("English stays unprefixed and /en redirects permanently", async ({ page, request }) => {
  const home = await page.goto("/");
  expect(home?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(uiFor("en").hero.headline);

  const redirected = await request.get("/en/services", { maxRedirects: 0 });
  expect(redirected.status()).toBe(308);
  expect(redirected.headers().location).toBe("/services");
});

test("unknown locale prefix returns 404", async ({ page, request, expectedProblems }) => {
  expectedProblems.push(/status of 404/);
  expect((await request.get("/de")).status()).toBe(404);
  await page.goto("/de/services");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(uiFor("en").notFound.heading);
});

test("language switcher keeps the page and query string", async ({ page }) => {
  await page.goto("/contact?service=mobile-apps");
  if (isMobile(page)) {
    await point(page.locator("summary", { hasText: "Menu" }));
  }
  const englishSwitcher = page
    .getByRole("navigation", { name: "Language" })
    .locator("visible=true");
  await point(englishSwitcher.getByRole("link", { name: "Français" }));
  await expect(page).toHaveURL("/fr/contact?service=mobile-apps");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByLabel(uiFor("fr").contact.fields.service)).toHaveValue("mobile-apps");

  if (isMobile(page)) {
    await point(page.locator("summary", { hasText: uiFor("fr").shell.menu }));
  }
  await point(
    page
      .getByRole("navigation", { name: "Langue" })
      .locator("visible=true")
      .getByRole("link", { name: "Español" }),
  );
  await expect(page).toHaveURL("/es/contact?service=mobile-apps");
});

test("sitemap lists every locale with hreflang alternates", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of [
    "/",
    "/services",
    "/contact",
    "/fr",
    "/es",
    "/zh",
    "/fr/services",
    "/zh/contact",
  ]) {
    expect(sitemap).toContain(`<loc>${new URL(path, "https://malusi.test").href}</loc>`);
  }
  expect(sitemap).toContain('hreflang="zh-Hans"');
  expect(sitemap).toContain('hreflang="x-default"');
});

test("Chinese pages load the SC font variable", async ({ page }) => {
  await page.goto("/zh");
  await expect(page.locator("html")).toHaveAttribute("data-locale", "zh");
  const face = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--font-noto-sans-sc"),
  );
  expect(face.trim().length).toBeGreaterThan(0);
  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toMatch(/Noto Sans SC|noto/i);
});
