import { pages } from "../support/pages";
import { declineAnalytics, expect, isMobile, mainMenu, point, test } from "../support/test";

test.beforeEach(({ page }) => declineAnalytics(page));

test("moves through the site from the menu to the contact form", async ({
  page,
  expectedProblems,
}) => {
  // Language-switcher prefetch can race a soft 404 in the console under rewrite.
  expectedProblems.push(/status of 404/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Start a project" }).first()).toBeInViewport();

  for (const [link, path, heading] of [
    ["Work", "/work", "Selected work."],
    ["Process", "/process", "How we play it, step by step."],
    ["About", "/about", "Who you’d be building with."],
    ["FAQ", "/faq", "Good questions."],
    ["Services", "/services", "Four kinds of thing we make."],
  ] as const) {
    await point((await mainMenu(page)).getByRole("link", { name: link, exact: true }));
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(500);
  }

  await point(page.getByRole("main").getByRole("link", { name: /^Mobile apps/ }));
  await expect(page).toHaveURL("/services/mobile-apps");
  await point(page.getByRole("main").getByRole("link", { name: "Start a project" }).first());
  await expect(page).toHaveURL("/contact?service=mobile-apps");
  await expect(page.getByLabel("What do you need?")).toHaveValue("mobile-apps");
});

test("opens an answer, throws a toy, and offers the way in again further down", async ({
  page,
  expectedProblems,
}) => {
  expectedProblems.push(/status of 404/);
  await page.goto("/");
  const toy = page.locator('[data-toy="ring"]').first();
  await expect(toy).toHaveCSS("visibility", "visible");
  await toy.scrollIntoViewIfNeeded();
  const place = () => toy.evaluate((node) => getComputedStyle(node).transform);
  // Let the pile settle, which also proves that it does.
  let before = "";
  await expect(async () => {
    const now = await place();
    const still = now === before;
    before = now;
    expect(still).toBe(true);
  }).toPass({ intervals: [400] });

  // The ring is hollow, so take hold of its band rather than its middle.
  const [x, y] = await toy.evaluate((ring) => {
    const { left, top, width, height } = ring.getBoundingClientRect();
    return [left + width / 2 - ring.clientWidth * 0.36, top + height / 2];
  });
  await page.mouse.move(x, y, { steps: 10 });
  await page.mouse.down();
  await page.mouse.move(x - 60, y - 130, { steps: 40 });
  await page.mouse.up();
  await expect.poll(place).not.toBe(before);
  await page.waitForTimeout(1500);

  const question = page.locator("summary", { hasText: "How much does a project cost?" });
  if (isMobile(page)) {
    await page.getByRole("heading", { name: "What shall we make?" }).scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 900);
    await expect(page.locator('[data-cta="sticky"]')).toBeInViewport();
  }
  await point(question);
  await expect(page.getByText(/priced after a first conversation/)).toBeVisible();
  await expect(page.getByText("How pricing works")).toBeVisible();
  await page.locator('[data-cta="closing"]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-cta="closing"]')).toBeInViewport();
});

test("has no broken internal links", async ({ page, request }) => {
  const links = new Set<string>();
  for (const { path } of pages) {
    await page.goto(path);
    const found = await page
      .locator('a[href^="/"]')
      .evaluateAll((all) => all.map((link) => link.getAttribute("href") ?? ""));
    for (const link of found) links.add(link);
  }
  expect(links.size).toBeGreaterThan(pages.length);
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200);
});

test("answers unknown addresses, prototype routes among them, with a 404", async ({
  page,
  request,
  expectedProblems,
}) => {
  expectedProblems.push(/status of 404/);
  for (const path of ["/prototype", "/prototype/playset", "/services/blockchain", "/api/nope"]) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("That piece isn’t in the box.");
  await point(page.getByRole("link", { name: "Back to the home page" }));
  await expect(page).toHaveURL("/");
});

test("publishes a sitemap, organization data and security headers", async ({ page, request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const { path } of pages) {
    expect(sitemap).toContain(`<loc>${new URL(path, "https://malusi.test").href}</loc>`);
  }
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: https://malusi.test/sitemap.xml",
  );
  const response = await page.goto("/");
  const organization = await page.locator('script[type="application/ld+json"]').textContent();
  expect(JSON.parse(organization ?? "")).toMatchObject({
    "@type": "Organization",
    name: "Malusi Solutions",
    url: "https://malusi.test/",
  });
  expect(response?.headers()).toMatchObject({
    "content-security-policy": expect.stringContaining("frame-ancestors 'none'"),
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": expect.stringContaining("camera=()"),
  });
});
