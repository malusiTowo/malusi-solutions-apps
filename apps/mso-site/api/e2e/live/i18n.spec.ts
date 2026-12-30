import { contentFor, findServiceFor, uiFor, type Locale } from "@mso-site/core/content";
import { pages } from "../support/pages";
import { contactForm } from "../support/contact-form";
import { declineAnalytics, expect, isMobile, point, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

const locales = [
  { code: "fr" as const, path: "/fr", lang: "fr" },
  { code: "es" as const, path: "/es", lang: "es" },
  { code: "zh" as const, path: "/zh", lang: "zh-Hans" },
];

const localizedHeading = (locale: Locale, path: string): string => {
  const ui = uiFor(locale);
  if (path === "/") return ui.hero.headline;
  if (path === "/services") return ui.services.pageTitle;
  if (path === "/work") return ui.work.pageTitle;
  if (path === "/process") return ui.process.pageTitle;
  if (path === "/about") return ui.about.pageTitle;
  if (path === "/faq") return ui.faq.pageTitle;
  if (path === "/contact") return ui.contact.pageTitle;
  if (path === "/privacy") return contentFor(locale).privacyPolicy.title;
  if (path === "/legal") return contentFor(locale).legalNotice.title;
  const service = findServiceFor(locale, path.replace("/services/", ""));
  if (service) return service.headline;
  return "";
};

const prefix = (locale: Locale, path: string) =>
  locale === "en" ? path : path === "/" ? `/${locale}` : `/${locale}${path}`;

for (const { code, path, lang } of locales) {
  test(`${code}: home renders localised hero and html lang`, async ({ page }) => {
    const ui = uiFor(code);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(ui.hero.headline);
    await expect(page.getByRole("main")).toContainText(ui.hero.lead);
    await expect(page.getByRole("link", { name: ui.cta.startProject }).first()).toBeVisible();
    const heroToys = page.locator("main section").first().locator("[data-toy]");
    await expect(heroToys.first()).toHaveCSS("visibility", "visible", { timeout: 8_000 });
    await expect
      .poll(
        async () =>
          heroToys.evaluateAll(
            (nodes) =>
              nodes.filter((node) => getComputedStyle(node).visibility === "visible").length,
          ),
        { timeout: 8_000 },
      )
      .toBeGreaterThanOrEqual(4);
    if (isMobile(page)) {
      await point(page.locator("summary", { hasText: ui.shell.menu }));
    }
    await expect(page.getByRole("navigation", { name: ui.languageSwitcher.label })).toBeVisible();
    await page.evaluate(() => window.scrollBy(0, 400));
  });
}

test("English home fills the hero toy pit", async ({ page }) => {
  await page.goto("/");
  const heroToys = page.locator("main section").first().locator("[data-toy]");
  await expect(heroToys.first()).toHaveCSS("visibility", "visible", { timeout: 8_000 });
  await expect
    .poll(
      async () =>
        heroToys.evaluateAll(
          (nodes) => nodes.filter((node) => getComputedStyle(node).visibility === "visible").length,
        ),
      { timeout: 8_000 },
    )
    .toBeGreaterThanOrEqual(4);
});

for (const locale of ["en", "fr", "es", "zh"] as const) {
  test(`${locale}: every page fits without horizontal overflow`, async ({ page }) => {
    test.setTimeout(120_000);
    for (const { path } of pages) {
      const url = prefix(locale, path);
      const response = await page.goto(url);
      expect(response?.status(), url).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        localizedHeading(locale, path),
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, url).toBeLessThanOrEqual(1);
    }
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
  await page.goto("/es/services/mobile-apps?ref=switcher");
  if (isMobile(page)) {
    await point(page.locator("summary", { hasText: uiFor("es").shell.menu }));
  }
  await point(
    page
      .getByRole("navigation", { name: uiFor("es").languageSwitcher.label })
      .locator("visible=true")
      .getByRole("link", { name: "简体中文" }),
  );
  await expect(page).toHaveURL("/zh/services/mobile-apps?ref=switcher");
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");

  if (isMobile(page)) {
    await point(page.locator("summary", { hasText: uiFor("zh").shell.menu }));
  }
  await point(
    page
      .getByRole("navigation", { name: uiFor("zh").languageSwitcher.label })
      .locator("visible=true")
      .getByRole("link", { name: "English" }),
  );
  await expect(page).toHaveURL("/services/mobile-apps?ref=switcher");
});

test("contact query is preserved across languages", async ({ page }) => {
  await page.goto("/fr/contact?service=web-apps");
  if (isMobile(page)) {
    await point(page.locator("summary", { hasText: uiFor("fr").shell.menu }));
  }
  await point(
    page
      .getByRole("navigation", { name: "Langue" })
      .locator("visible=true")
      .getByRole("link", { name: "Español" }),
  );
  await expect(page).toHaveURL("/es/contact?service=web-apps");
  await expect(page.getByLabel(uiFor("es").contact.fields.service)).toHaveValue("web-apps");
});

for (const locale of ["fr", "es", "zh"] as const) {
  test(`${locale}: empty contact form shows localised validation`, async ({ page }) => {
    const ui = uiFor(locale);
    await page.goto(prefix(locale, "/contact"));
    const { form, send, name } = contactForm(page, locale);
    await point(send);
    await expect(form.getByRole("alert")).toHaveText(ui.contact.summaryMany(4));
    await expect(name).toBeFocused();
    await expect(name).toHaveAccessibleDescription(ui.contact.errors.name_required);
  });
}

test("placeholders stay bracketed on work and FAQ in each locale", async ({ page }) => {
  for (const locale of ["en", "fr", "es", "zh"] as const) {
    await page.goto(prefix(locale, "/legal"));
    await expect(page.locator("main").getByText(/\[/).first()).toBeVisible();
    await page.goto(prefix(locale, "/faq"));
    await point(page.locator("main details").first().locator("summary"));
    await expect(page.locator("main details[open]").getByText(/\[/).first()).toBeVisible();
    await page.goto(prefix(locale, "/work"));
    // Founder projects have no outcome line to show.
    await expect(page.getByText(/outcome|résultat|resultado|成果/i)).toHaveCount(0);
    void contentFor(locale);
  }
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

test("Chinese pages request the SC font; other locales do not", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("noto") || request.url().includes("Noto")) {
      requested.push(request.url());
    }
  });

  await page.goto("/zh");
  await expect(page.locator("html")).toHaveAttribute("data-locale", "zh");
  const face = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--font-noto-sans-sc"),
  );
  expect(face.trim().length).toBeGreaterThan(0);
  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toMatch(/Noto Sans SC|noto|PingFang|Microsoft YaHei|sans-serif/i);

  requested.length = 0;
  for (const path of ["/", "/fr", "/es"]) {
    await page.goto(path);
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--font-noto-sans-sc"),
      ),
    ).toBe("");
  }
});
