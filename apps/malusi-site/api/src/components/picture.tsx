import type { Image as ContentImage } from "@malusi-site/core/content";
import Image from "next/image";

/**
 * A picture, or the block standing in for one. `className` draws the block, which also
 * shows behind a picture that is loading or broken, and gives it a position and a size.
 */
export function Picture({
  image,
  className,
  sizes,
}: {
  image: ContentImage | undefined;
  className?: string | undefined;
  sizes: string;
}) {
  if (image === undefined) return <div className={className} aria-hidden />;
  if (image.kind === "placeholder") {
    return <div className={className} role="img" aria-label={image.alt} />;
  }
  return (
    <div className={className}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} style={{ objectFit: "cover" }} />
    </div>
  );
}
