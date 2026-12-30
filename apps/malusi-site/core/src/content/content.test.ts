import { describe, expect, it } from "vitest";
import { siteContentSource } from "./data";
import { CategoryIcons, ReservedCategorySlugs } from "./schema";
import { buildSite, findCategory, imagesOf } from "./site";

const source = siteContentSource;
const [category] = source.categories;
const [item] = source.items;
if (!category || !item) throw new Error("content fixtures are empty");

/** The message a build stops with, or an empty string when the content is fine. */
const problemsWith = (value: unknown): string => {
  try {
    buildSite(value);
    return "";
  } catch (error) {
    return String(error);
  }
};
const withCategory = (change: object) => ({
  ...source,
  categories: [{ ...category, ...change }],
  items: [],
});
const withItem = (change: object) => ({ ...source, items: [{ ...item, ...change }] });
const asset = { kind: "asset", src: "/photo.jpg", alt: "A photo", aspect: "3:2" };

describe("content validation", () => {
  it("accepts the committed content", () => {
    expect(problemsWith(source)).toBe("");
  });

  it("accepts entries with every optional field left out", () => {
    const { slug, title, description, layout, order, visible } = category;
    const bare = { slug, title, description, layout, order, visible };
    const items = [{ id: "bare", categorySlug: slug, title: "Bare" }];
    expect(problemsWith({ ...source, categories: [bare], items })).toBe("");
  });

  it.each([
    ["a missing title", withCategory({ title: undefined }), "categories.0.title"],
    ["an empty title", withCategory({ title: "" }), "must not be empty"],
    ["a title that shows nothing", withCategory({ title: " \u200b\u202e " }), "must not be empty"],
    ["a very long title", withItem({ title: "a".repeat(121) }), "items.0.title"],
    [
      "a very long bio",
      { ...source, profile: { ...source.profile, bio: "a".repeat(4001) } },
      "bio",
    ],
    ["an unknown layout", withCategory({ layout: "carousel" }), "must be one of: grid, list"],
    ["an unknown icon", withCategory({ icon: "swirl" }), "categories.0.icon"],
    ["a misspelt field", withItem({ sumary: "Oops" }), "items.0.sumary"],
    ["a slug with a space", withCategory({ slug: "my films" }), "categories.0.slug"],
    ["an uppercase slug", withCategory({ slug: "Films" }), "lowercase words"],
    ["a slug with a path separator", withCategory({ slug: "a/b" }), "categories.0.slug"],
    ["a slug that climbs", withCategory({ slug: ".." }), "categories.0.slug"],
    ["a script link", withItem({ url: "javascript:alert(1)" }), "https: or mailto:"],
    ["a data link", withItem({ url: "data:text/html,hi" }), "items.0.url"],
    ["a plain http link", withItem({ url: "http://a.test" }), "items.0.url"],
    ["a malformed link", withItem({ url: "https://" }), "items.0.url"],
    ["a link hiding its host", withItem({ url: "https://bank.test@evil.test" }), "items.0.url"],
    ["an endless link", withItem({ url: `https://a.test/${"a".repeat(2048)}` }), "items.0.url"],
    ["a picture without alt text", withItem({ image: { ...asset, alt: undefined } }), "alt"],
    ["a picture of another kind", withItem({ image: { ...asset, src: "/photo.gif" } }), "src"],
    ["a picture on another site", withItem({ image: { ...asset, src: "//a.test/b.jpg" } }), "src"],
    ["a duplicate slug", { ...source, categories: [category, category] }, "duplicate slug"],
    ["a duplicate id", { ...source, items: [item, item] }, `duplicate id "${item.id}"`],
    ["an unknown category", withItem({ categorySlug: "nope" }), 'unknown category "nope"'],
    [
      "a site address with a path",
      { ...source, settings: { ...source.settings, siteUrl: "https://a.test/b" } },
      "settings.siteUrl",
    ],
  ])("stops on %s", (_name, value, message) => {
    expect(problemsWith(value)).toContain("Invalid site content");
    expect(problemsWith(value)).toContain(message);
  });

  it.each([...ReservedCategorySlugs])("stops on the reserved slug %s", (slug) => {
    const problems = problemsWith(withCategory({ slug }));
    expect(problems).toContain("Invalid site content");
    expect(problems).toContain(`"${slug}" is reserved for a Next.js route`);
  });

  it("names every problem at once", () => {
    const problems = problemsWith({
      ...source,
      categories: [{ ...category, title: "", layout: "carousel" }],
    });
    expect(problems).toContain("categories.0.title");
    expect(problems).toContain("categories.0.layout");
  });
});

describe("the site", () => {
  const second = { ...category, slug: "second", order: 1 };
  const third = { ...category, slug: "third", order: 2 };

  it("orders categories, and puts items without an order last", () => {
    const items = [
      { id: "c", categorySlug: "third", title: "C" },
      { id: "b", categorySlug: "third", title: "B", order: 2 },
      { id: "a", categorySlug: "third", title: "A", order: 1 },
    ];
    const site = buildSite({ ...source, categories: [third, second], items });
    expect(site.categories.map(({ slug }) => slug)).toEqual(["second", "third"]);
    expect(findCategory(site, "third")?.items.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("gives every category artwork, chosen or not, however many there are", () => {
    const { icon: _icon, ...plain } = category;
    const categories = Array.from({ length: CategoryIcons.length + 1 }, (_, order) => ({
      ...plain,
      slug: `category-${order}`,
      order,
    }));
    const chosen = { ...plain, slug: "chosen", order: 99, icon: "flower" };
    const site = buildSite({ ...source, categories: [...categories, chosen], items: [] });
    expect(site.categories.map(({ icon }) => icon)).toEqual([
      ...CategoryIcons,
      CategoryIcons[0],
      "flower",
    ]);
  });

  it("keeps a hidden category, its items and its pictures off the site", () => {
    const hidden = { ...second, visible: false };
    const items = [
      { id: "kept", categorySlug: "third", title: "Kept", featured: true },
      { id: "secret", categorySlug: "second", title: "Secret", featured: true, image: asset },
    ];
    const site = buildSite({ ...source, categories: [hidden, third], items });
    expect(findCategory(site, "second")).toBeUndefined();
    expect(site.featured.map(({ id }) => id)).toEqual(["kept"]);
    expect(imagesOf(site)).toEqual([]);
  });

  it("features only what is marked", () => {
    const items = [
      { id: "yes", categorySlug: "second", title: "Yes", featured: true },
      { id: "no", categorySlug: "second", title: "No" },
    ];
    const site = buildSite({ ...source, categories: [second], items });
    expect(site.featured.map(({ id }) => id)).toEqual(["yes"]);
  });
});
