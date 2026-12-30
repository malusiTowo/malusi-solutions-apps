import type { ImageAspect, SiteContentSource } from "../schema";

/** The one spelling of "Malusi has not supplied this yet". */
export const toSupply = (what: string) => `[${what} — to be supplied]`;

/** Numbered placeholder items, one per aspect, e.g. "[Film title 02 — to be supplied]". */
export const placeholderItems = (options: {
  readonly categorySlug: string;
  readonly noun: string;
  readonly aspects: ReadonlyArray<ImageAspect>;
  /** How many of the first items also appear on the home page. */
  readonly featured?: number;
}): SiteContentSource["items"] =>
  options.aspects.map((aspect, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id: `${options.categorySlug}-${number}`,
      categorySlug: options.categorySlug,
      title: toSupply(`${options.noun} ${number}`),
      summary: toSupply("Short description"),
      image: {
        kind: "placeholder",
        alt: `Placeholder: ${options.noun.toLowerCase()} ${number} image to be supplied`,
        aspect,
      },
      featured: index < (options.featured ?? 0),
    };
  });
