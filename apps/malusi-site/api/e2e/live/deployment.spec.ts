import { expect, site, test } from "../support/test";

test("invites search engines to every page", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: https://malusi.test/sitemap.xml",
  );
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const path of ["/", ...site.categories.map(({ slug }) => `/${slug}`)]) {
    expect(sitemap).toContain(`<loc>https://malusi.test${path}</loc>`);
  }
});

test("sends security headers with every page", async ({ request }) => {
  for (const path of ["/", `/${site.categories[0]?.slug}`, "/not-a-real-page"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers).not.toHaveProperty("x-robots-tag");
    expect(headers).not.toHaveProperty("x-powered-by");
  }
});
