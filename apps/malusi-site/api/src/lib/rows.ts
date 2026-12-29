import type { Item } from "@malusi-site/core/content";
import { ratioOf } from "./ratio";

const widthOf = ({ image }: Item) => (image ? ratioOf(image) : 1);

/**
 * Splits items into rows of about `width` (in units of row height), all as equal as the
 * order allows, so a justified row can share one height and none is left with one item.
 */
export const toRows = (items: ReadonlyArray<Item>, width: number): Array<Array<Item>> => {
  const total = items.reduce((sum, item) => sum + widthOf(item), 0);
  const count = Math.max(1, Math.round(total / width));
  const rows = Array.from({ length: count }, (): Array<Item> => []);
  let before = 0;
  for (const item of items) {
    const middle = before + widthOf(item) / 2;
    rows[Math.min(count - 1, Math.floor((middle / total) * count))]?.push(item);
    before += widthOf(item);
  }
  return rows.filter((row) => row.length > 0);
};
