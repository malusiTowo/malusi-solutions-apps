import type { Image } from "@malusi-site/core/content";

/** Width over height. An entry without a picture takes the square of a record sleeve. */
export const ratioOf = (image: Image | undefined): number => {
  const [width = 1, height = 1] = image?.aspect.split(":").map(Number) ?? [];
  return width / height;
};
