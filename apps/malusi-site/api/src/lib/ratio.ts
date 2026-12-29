import type { Image as ContentImage } from "@malusi-site/core/content";

export const ratioOf = ({ aspect }: ContentImage): number => {
  const [width = 1, height = 1] = aspect.split(":").map(Number);
  return width / height;
};
