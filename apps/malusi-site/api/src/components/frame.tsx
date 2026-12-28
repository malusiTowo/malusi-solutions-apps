import type { Image as ContentImage } from "@malusi-site/core/content";
import NextImage from "next/image";
import type { CSSProperties, ReactNode } from "react";

const ratioOf = ({ aspect }: ContentImage): number => {
  const [width = 1, height = 1] = aspect.split(":").map(Number);
  return width / height;
};

/** `--ratio` lets a layout size a box from its image, e.g. for justified rows. */
export const ratioStyle = (image: ContentImage | undefined, extra?: CSSProperties) =>
  ({ ...extra, "--ratio": image ? ratioOf(image) : 1 }) as CSSProperties;

/**
 * An image, or the neutral block standing in for one. The block's look comes from
 * `className`; it is always labelled, so a placeholder is never mistaken for content.
 */
export function Frame({
  image,
  className = "",
  style,
  sizes = "(min-width: 800px) 50vw, 100vw",
  label = true,
  children,
}: {
  image: ContentImage;
  className?: string | undefined;
  style?: CSSProperties;
  sizes?: string;
  label?: boolean;
  children?: ReactNode;
}) {
  const box = {
    className: `relative overflow-hidden ${className}`,
    style: ratioStyle(image, style),
  };
  if (image.kind === "asset") {
    return (
      <div {...box}>
        <NextImage src={image.src} alt={image.alt} fill sizes={sizes} className="object-cover" />
        {children}
      </div>
    );
  }
  return (
    <div {...box} role="img" aria-label={image.alt}>
      {children}
      {label && (
        <span className="absolute left-3 top-3 text-[11px] leading-none">
          Image to be supplied ({image.aspect})
        </span>
      )}
    </div>
  );
}
