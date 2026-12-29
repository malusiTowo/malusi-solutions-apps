import { Effect, Either, Schema } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { siteContentSource } from "./data";
import { ContentError, decodeContent } from "./load";
import { AssetPath, isSafeUrl, Slug } from "./schema";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const isSlug = Schema.is(Slug);
const isAssetPath = Schema.is(AssetPath);

describe("content boundaries (fuzz)", () => {
  it("fails with a ContentError, never a crash, on arbitrary input", async () => {
    await fc.assert(
      fc.property(fc.anything(), (value) => {
        const result = Effect.runSync(Effect.either(decodeContent(value)));
        expect(Either.isLeft(result) && result.left).toBeInstanceOf(ContentError);
      }),
    );
  });

  it("only accepts slugs that survive URL encoding unchanged", async () => {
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
    const noise = fc.constantFrom("", " ", "\n", "\t", "\u0000", "\u0001");
    await fc.assert(
      fc.property(scheme, noise, noise, fc.boolean(), fc.string(), (name, lead, mid, up, rest) => {
        const cased = up ? name.toUpperCase() : name;
        const url = `${lead}${cased.slice(0, 2)}${mid}${cased.slice(2)}:${rest}`;
        expect(isSafeUrl(url)).toBe(false);
      }),
    );
  });

  it("keeps asset paths on this origin", async () => {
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

  it("carries unicode, RTL and markup through as plain text", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "grapheme", minLength: 1, maxLength: 20 }), (value) => {
        fc.pre(value.trim().length > 0 && value.length <= 120);
        const name = `<b>${value}</b>`.slice(0, 120);
        const source = { ...siteContentSource, profile: { ...siteContentSource.profile, name } };
        expect(Effect.runSync(decodeContent(source)).profile.name).toBe(name);
      }),
    );
  });
});
