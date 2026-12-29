import { Schema } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { siteContentSource } from "./data";
import { ContentError, parseContent } from "./parse";
import { AssetPath, SafeUrl, SiteUrl, Slug } from "./schema";
import { buildSite, findCategory } from "./site";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const isSlug = Schema.is(Slug);
const isSafeUrl = Schema.is(SafeUrl);
const isSiteUrl = Schema.is(SiteUrl);
const isAssetPath = Schema.is(AssetPath);

const { profile, categories, items } = siteContentSource;

describe("content boundaries (fuzz)", () => {
  it("fails with a ContentError, never a crash, on arbitrary input", async () => {
    await fc.assert(
      fc.property(fc.anything({ withNullPrototype: true }), (value) => {
        expect(() => parseContent(value)).toThrow(ContentError);
      }),
    );
  });

  it("fails with a ContentError when any one field is replaced by something else", async () => {
    const replace = (fields: object) =>
      fc.record({ field: fc.constantFrom(...Object.keys(fields)), value: fc.anything() });
    await fc.assert(
      fc.property(
        replace(categories[0] ?? {}),
        replace(items[0] ?? {}),
        replace(profile),
        (category, item, person) => {
          const source = {
            ...siteContentSource,
            categories: [{ ...categories[0], [category.field]: category.value }],
            items: [{ ...items[0], [item.field]: item.value }],
            profile: { ...profile, [person.field]: person.value },
          };
          try {
            parseContent(source);
          } catch (error) {
            expect(error).toBeInstanceOf(ContentError);
          }
        },
      ),
    );
  });

  it("only accepts slugs that mean the same thing in an address", async () => {
    const nearSlug = fc.string({ unit: fc.constantFrom("a", "Z", "0", "-", ".", "/", "%", " ") });
    await fc.assert(
      fc.property(fc.oneof(fc.string({ unit: "binary" }), nearSlug), (value) => {
        if (!isSlug(value)) return;
        expect(encodeURIComponent(value)).toBe(value);
        expect(new URL(`/${value}`, "https://x.test").pathname).toBe(`/${value}`);
      }),
    );
  });

  it("refuses every scheme except https and mailto, however it is disguised", async () => {
    const scheme = fc.constantFrom("javascript", "data", "vbscript", "http", "file", "blob");
    const noise = fc.constantFrom("", " ", "\n", "\t", "\u0000", "\u0001", "\u00a0");
    await fc.assert(
      fc.property(scheme, noise, noise, fc.boolean(), fc.string(), (name, lead, mid, up, rest) => {
        const cased = up ? name.toUpperCase() : name;
        const url = `${lead}${cased.slice(0, 2)}${mid}${cased.slice(2)}:${rest}`;
        expect(isSafeUrl(url)).toBe(false);
      }),
    );
  });

  it("accepts a link only where it leads to the host it shows", async () => {
    const part = fc.constantFrom("https:", "//", "/", "\\", "@", ":", "a.test", "b.test", "?", "#");
    await fc.assert(
      fc.property(fc.array(part, { maxLength: 8 }), (parts) => {
        const value = parts.join("");
        if (!isSafeUrl(value)) return;
        const { protocol, username, password } = new URL(value);
        expect([protocol, username, password]).toEqual(["https:", "", ""]);
        expect(value).not.toContain("\\");
        if (isSiteUrl(value)) expect(new URL(value).href).toBe(`${new URL(value).origin}/`);
      }),
    );
  });

  it("keeps pictures on this site and inside its public folder", async () => {
    const part = fc.constantFrom("/", "\\", "..", "a", "evil.test", ".png", "%2e", ":", "@");
    await fc.assert(
      fc.property(fc.array(part, { maxLength: 8 }), (parts) => {
        const path = parts.join("");
        if (!isAssetPath(path)) return;
        const url = new URL(path, "https://x.test");
        expect(url.origin).toBe("https://x.test");
        expect(url.pathname).toBe(path);
      }),
    );
  });

  it("carries unicode, emoji, right-to-left text and markup through unchanged", async () => {
    const visible = fc
      .string({ unit: "grapheme", minLength: 1, maxLength: 20 })
      .filter((value) => /[\p{L}\p{N}\p{S}]/u.test(value) && value.length <= 100);
    await fc.assert(
      fc.property(
        visible,
        fc.constantFrom("", "\u202e", "مرحبا ", "👩🏽‍🎤 ", "<script>"),
        (value, lead) => {
          const name = `${lead}${value}`;
          const source = { ...siteContentSource, profile: { ...profile, name } };
          expect(parseContent(source).profile.name).toBe(name);
        },
      ),
    );
  });

  it("finds only the categories it has, whatever it is asked for", async () => {
    const site = buildSite(siteContentSource);
    const slugs = site.categories.map(({ slug }) => slug);
    const near = fc
      .tuple(fc.constantFrom(...slugs), fc.constantFrom("", "/", " ", "%20", "..", "\u0000", "s"))
      .map((parts) => parts.join(""));
    const special = fc.constantFrom("__proto__", "constructor", "toString", "0", "length");
    await fc.assert(
      fc.property(fc.oneof(fc.string({ unit: "binary" }), near, special), (slug) => {
        expect(findCategory(site, slug)?.slug).toBe(slugs.includes(slug) ? slug : undefined);
      }),
    );
  });
});
