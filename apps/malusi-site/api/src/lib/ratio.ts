import type { Item } from "@malusi-site/core/content";

/** Width over height. An item without a picture takes the square of a record sleeve. */
export const ratioOf = ({ image }: Pick<Item, "image">): number => {
  const [width = 1, height = 1] = image?.aspect.split(":").map(Number) ?? [];
  return width / height;
};
