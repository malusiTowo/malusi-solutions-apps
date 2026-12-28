import { Effect, Either } from "effect";
import { describe, expect, it } from "vitest";
import { siteContentSource } from "./data";
import { decodeContent } from "./load";
import { CategoryNotFound, Content, ContentLive, makeContent } from "./service";

const source = siteContentSource;
const [category] = source.categories;
const [item] = source.items;
if (!category || !item) throw new Error("content fixtures are empty");

const issuesOf = (value: unknown): string => {
  const result = Effect.runSync(Effect.either(decodeContent(value)));
  return Either.isLeft(result) ? result.left.message : "";
};

describe("site content", () => {
  it("accepts the committed content", () => {
    expect(issuesOf(source)).toBe("");
  });

  it("names the field when a title is missing", () => {
    const { title: _title, ...untitled } = category;
    expect(issuesOf({ ...source, categories: [untitled] })).toContain("categories.0.title");
  });

  it("rejects a duplicate category slug", () => {
    expect(issuesOf({ ...source, categories: [...source.categories, category] })).toContain(
      `duplicate slug "${category.slug}"`,
    );
  });

  it("rejects a duplicate item id", () => {
    expect(issuesOf({ ...source, items: [item, item] })).toContain(`duplicate id "${item.id}"`);
  });

  it("rejects an item in an unknown category", () => {
    expect(issuesOf({ ...source, items: [{ ...item, categorySlug: "nope" }] })).toContain(
      'unknown category "nope"',
    );
  });

  it("rejects an image without alt text", () => {
    const image = { kind: "asset", src: "/photo.jpg", aspect: "3:2" };
    expect(issuesOf({ ...source, items: [{ ...item, image }] })).toContain("alt");
  });

  it("rejects an unknown layout", () => {
    expect(
      issuesOf({ ...source, categories: [{ ...category, layout: "carousel" }], items: [] }),
    ).toContain("categories.0.layout");
  });
});

describe("Content service", () => {
  it("fails a lookup for an unknown slug", () => {
    const lookup = Effect.flatMap(Content, (content) => content.category("Companies"));
    const error = Effect.runSync(Effect.flip(lookup).pipe(Effect.provide(ContentLive)));
    expect(error).toBeInstanceOf(CategoryNotFound);
  });

  it("hides invisible categories along with their featured items", () => {
    const content = Effect.runSync(
      makeContent({
        ...source,
        categories: source.categories.map((entry) => ({ ...entry, visible: entry === category })),
      }),
    );
    expect(content.categories.map((entry) => entry.slug)).toEqual([category.slug]);
    expect(content.featured.every((entry) => entry.categorySlug === category.slug)).toBe(true);
  });

  it("turns a new category entry into a page without any other change", () => {
    const content = Effect.runSync(
      makeContent({
        ...source,
        categories: [...source.categories, { ...category, slug: "new-interest", order: 0 }],
        items: [...source.items, { ...item, id: "new-item", categorySlug: "new-interest" }],
      }),
    );
    expect(content.categories[0]?.slug).toBe("new-interest");
    expect(Effect.runSync(content.category("new-interest")).items).toHaveLength(1);
  });
});
