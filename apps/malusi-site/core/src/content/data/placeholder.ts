import type { ImageAspect, SiteContentSource } from "../schema";

type ItemSource = SiteContentSource["items"][number];

/** The one spelling of "Malusi has not supplied this yet". */
export const toSupply = (what: string) => `[${what} — to be supplied]`;

export const placeholderImage = (what: string, aspect: ImageAspect) => ({
  kind: "placeholder" as const,
  alt: `Placeholder: ${what} to be supplied`,
  aspect,
});

/** `count` numbered placeholder items, e.g. "[Film title 02 — to be supplied]". */
export const placeholderItems = (options: {
  readonly categorySlug: string;
  readonly noun: string;
  readonly aspects: ReadonlyArray<ImageAspect>;
  readonly featured?: ReadonlyArray<number>;
}): ReadonlyArray<ItemSource> =>
  options.aspects.map((aspect, index) => {
    const number = String(index + 1).padStart(2, "0");
    return {
      id: `${options.categorySlug}-${number}`,
      categorySlug: options.categorySlug,
      title: toSupply(`${options.noun} ${number}`),
      summary: toSupply("Short description"),
      date: toSupply("Year"),
      image: placeholderImage(`${options.noun.toLowerCase()} ${number} image`, aspect),
      order: index + 1,
      featured: options.featured?.includes(index + 1) ?? false,
    };
  });
