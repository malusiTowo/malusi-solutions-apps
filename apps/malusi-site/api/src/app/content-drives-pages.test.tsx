import { siteContentSource } from "@malusi-site/core/content/data";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

// The content files are the only thing this test changes, which is the promise it checks.
vi.mock(import("@malusi-site/core/content/data"), async (importOriginal) => {
  const { siteContentSource: source } = await importOriginal();
  const ceramics = {
    slug: "ceramics",
    title: "Ceramics",
    description: "Pots and <b>pans</b>",
    layout: "grid" as const,
    order: 99,
    visible: true,
  };
  const pot = { id: "first-pot", categorySlug: "ceramics", title: "First pot", featured: true };
  return {
    siteContentSource: {
      ...source,
      categories: [...source.categories, ceramics],
      items: [...source.items, pot],
    },
  };
});
vi.stubEnv("VERCEL_ENV", "production");
vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://malusi.test");

const { default: HomePage } = await import("./page");
const categoryRoute = await import("./[category]/page");
const { default: sitemap } = await import("./sitemap");

const params = (category: string) => ({ params: Promise.resolve({ category }) });
const page = async (category: string) =>
  renderToStaticMarkup(await categoryRoute.default(params(category)));

it("puts a new category and its featured item on the home page", () => {
  const home = renderToStaticMarkup(<HomePage />);
  expect(home).toContain('href="/ceramics"');
  expect(home).toContain('href="/ceramics#first-pot"');
});

it("gives a new category its own page, metadata and sitemap entry", async () => {
  expect(categoryRoute.generateStaticParams()).toContainEqual({ category: "ceramics" });
  expect(await page("ceramics")).toContain("First pot");
  expect(await categoryRoute.generateMetadata(params("ceramics"))).toMatchObject({
    title: "Ceramics",
    alternates: { canonical: "/ceramics" },
  });
  expect(sitemap()).toContainEqual({ url: "https://malusi.test/ceramics" });
});

it("links the new category from every other category's page", async () => {
  for (const { slug } of siteContentSource.categories.slice(0, -1)) {
    expect(await page(slug)).toContain('href="/ceramics"');
  }
});

it("prints markup in content as text", async () => {
  expect(await page("ceramics")).toContain("Pots and &lt;b&gt;pans&lt;/b&gt;");
});

it.each(["nope", "Ceramics", "__proto__", ""])("has no page for %j", async (slug) => {
  await expect(page(slug)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  expect(await categoryRoute.generateMetadata(params(slug))).toEqual({});
});
