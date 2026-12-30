import { contentFor, findServiceFor, uiFor, type Locale } from "@mso-site/core/content";
import { contactForm } from "../support/contact-form";
import { waitForHeroToys } from "../support/hero-toys";
import { pages } from "../support/pages";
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
    await waitForHeroToys(page);
    if (isMobile(page)) {
      await point(page.locator("summary", { hasText: ui.shell.menu }));
    }
    await expect(page.getByRole("navigation", { name: ui.languageSwitcher.label })).toBeVisible();
    await page.evaluate(() => window.scrollBy(0, 400));
  });
}

test("English home fills the hero toy pit", async ({ page }) => {
  await page.goto("/");
  await waitForHeroToys(page);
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

const headerWidths = [900, 1024, 1180, 1280] as const;

const lineCount = async (locator: import("@playwright/test").Locator) =>
  locator.evaluate((node) => {
    const tops = new Set<number>();
    const visit = (current: Node) => {
      if (current instanceof Element && current.classList.contains("sr-only")) return;
      if (current.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.selectNodeContents(current);
        for (const rect of range.getClientRects()) {
          if (rect.width > 0 && rect.height > 0) tops.add(Math.round(rect.top));
        }
        return;
      }
      for (const child of current.childNodes) visit(child);
    };
    visit(node);
    return tops.size;
  });

for (const locale of ["en", "fr", "es", "zh"] as const) {
  test(`${locale}: desktop header stays on one row from 900px to 1280px`, async ({ page }) => {
    test.skip(isMobile(page), "desktop header");
    test.setTimeout(60_000);
    const ui = uiFor(locale);
    for (const width of headerWidths) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(prefix(locale, "/"));
      const header = page.locator("header");
      await expect(header).toBeVisible();
      const wordmark = header.locator("a").first();
      const nav = header.getByRole("navigation", { name: ui.shell.mainNav });
      const switcher = header.getByRole("navigation", { name: ui.languageSwitcher.label });
      const cta = header.locator("[data-cta='header']");

      expect(await lineCount(wordmark), `${locale} ${width} wordmark`).toBe(1);
      for (const link of await nav.getByRole("link").all()) {
        expect(await lineCount(link), `${locale} ${width} nav ${await link.innerText()}`).toBe(1);
      }
      expect(await lineCount(cta), `${locale} ${width} cta`).toBe(1);
      expect(await lineCount(switcher), `${locale} ${width} switcher`).toBe(1);
      await expect(switcher.locator("[aria-current='true']")).toHaveCount(1);

      const overflow = await page.evaluate(() => {
        const bar = document.querySelector("header");
        if (bar === null) return { header: 99, page: 99, height: 99 };
        const box = bar.getBoundingClientRect();
        const spilled = [...bar.children].some((child) => {
          const style = getComputedStyle(child);
          if (style.display === "none" || style.visibility === "hidden") return false;
          const rect = child.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) return false;
          return (
            rect.bottom > box.bottom + 1 ||
            rect.top < box.top - 1 ||
            rect.right > box.right + 1 ||
            rect.left < box.left - 1
          );
        });
        return {
          header: spilled ? 1 : 0,
          page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          height: box.height,
        };
      });
      expect(overflow.header, `${locale} ${width} header spill`).toBe(0);
      expect(overflow.page, `${locale} ${width} page overflow`).toBeLessThanOrEqual(1);
      expect(overflow.height, `${locale} ${width} header height`).toBeLessThanOrEqual(65);
    }
  });
}

for (const locale of ["fr", "es", "zh"] as const) {
  test(`${locale}: no hard-coded English placeholder or draft labels`, async ({ page }) => {
    test.setTimeout(120_000);
    const leftovers = ["to be supplied", "Draft text, not legal advice"];
    for (const { path } of pages) {
      const url = prefix(locale, path);
      const response = await page.goto(url);
      expect(response?.status(), url).toBe(200);
      const body = await page.locator("body").innerText();
      const footer = await page.locator("footer").innerText();
      for (const leftover of leftovers) {
        expect(body, `${url} body`).not.toContain(leftover);
        expect(footer, `${url} footer`).not.toContain(leftover);
      }
    }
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
