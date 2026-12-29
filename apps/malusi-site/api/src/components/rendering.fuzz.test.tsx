import type { Item } from "@malusi-site/core/content";
import * as fc from "fast-check";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Rack } from "./rack";
import { TrackList } from "./track-list";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const hostile = fc
  .array(
    fc.oneof(
      fc.constantFrom("<script>", "</p>", "<img src=x onerror=", '"', "'", "&lt;", "<!--", "-->"),
      fc.string({ unit: "grapheme", maxLength: 8 }),
    ),
    { minLength: 1, maxLength: 6 },
  )
  .map((parts) => parts.join(""));

const tagsIn = (html: string) =>
  html.match(/<[a-z!/][^>]*>/gi)?.map((tag) => tag.split(/[\s>]/)[0]);

describe("item text (fuzz)", () => {
  it.each([
    ["Rack", Rack],
    ["TrackList", TrackList],
  ])("never becomes markup in a %s", async (_name, Layout) => {
    const render = (text: string) => {
      const item: Item = {
        id: "item",
        categorySlug: "any",
        title: text,
        summary: text,
        date: text,
        tags: [text],
        image: { kind: "placeholder", alt: text, aspect: "1:1" },
        links: [{ label: text, url: "https://a.test" }],
      };
      return renderToStaticMarkup(<Layout items={[item]} />);
    };
    const expected = tagsIn(render("plain"));
    await fc.assert(
      fc.property(hostile, (text) => {
        expect(tagsIn(render(text))).toEqual(expected);
      }),
    );
  });
});
