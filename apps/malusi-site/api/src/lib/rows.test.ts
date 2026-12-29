import { ImageAspects, type Item } from "@malusi-site/core/content";
import { describe, expect, it } from "vitest";
import { toRows } from "./rows";

const items = (count: number): Array<Item> =>
  Array.from({ length: count }, (_, index) => ({
    id: `item-${index}`,
    categorySlug: "any",
    title: `Item ${index}`,
    image: {
      kind: "placeholder",
      alt: "Any",
      aspect: ImageAspects[index % ImageAspects.length] ?? "1:1",
    },
  }));

describe("toRows", () => {
  it("keeps every item once and in order", () => {
    for (const count of [0, 1, 2, 9, 31]) {
      const all = items(count);
      expect(toRows(all, 3.4).flat()).toEqual(all);
    }
  });

  it("does not strand the last item on a row of its own", () => {
    expect(toRows(items(9), 3.4).at(-1)?.length).toBeGreaterThan(1);
  });
});
