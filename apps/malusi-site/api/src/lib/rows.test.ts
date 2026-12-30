import { ImageAspects, type Item } from "@malusi-site/core/content";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { toRows } from "./rows";

const items = (count: number): Array<Item> =>
  Array.from({ length: count }, (_, index) => ({
    id: `item-${index}`,
    categorySlug: "any",
    title: `Item ${index}`,
    ...(index % 4 === 3
      ? {}
      : {
          image: {
            kind: "placeholder" as const,
            alt: "Any",
            aspect: ImageAspects[index % ImageAspects.length] ?? "1:1",
          },
        }),
  }));

describe("toRows", () => {
  it("keeps every item once and in order, with no empty row", async () => {
    await fc.assert(
      fc.property(fc.nat({ max: 80 }), (count) => {
        const rows = toRows(items(count), 3.4);
        expect(rows.flat()).toEqual(items(count));
        expect(rows.every((row) => row.length > 0)).toBe(true);
      }),
    );
  });

  it("does not strand the last item on a row of its own", () => {
    for (const count of [5, 9, 14]) {
      expect(toRows(items(count), 3.4).at(-1)?.length).toBeGreaterThan(1);
    }
  });
});
