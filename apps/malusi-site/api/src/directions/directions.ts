import { type SiteTheme, SiteThemes } from "@malusi-site/core/content";

export const directions = SiteThemes;
export type Direction = SiteTheme;

export const directionInfo: Record<Direction, { label: string; name: string; summary: string }> = {
  editorial: {
    label: "Editorial",
    name: "Editorial minimal",
    summary: "Oversized type, open white space, black on white with one blue.",
  },
  gallery: {
    label: "Gallery",
    name: "Visual gallery",
    summary: "Dark and image-led. Full-bleed frames, reels to scroll, a lightbox.",
  },
  playful: {
    label: "Playful",
    name: "Playful modular",
    summary: "A bento board of colour blocks, each with its own small moving part.",
  },
};

export const isDirection = (value: string | undefined): value is Direction =>
  directions.some((direction) => direction === value);

export const homeHref = (direction: Direction) => `/prototype/${direction}`;

export const categoryHref = (direction: Direction, slug: string) =>
  `/prototype/${direction}/${slug}`;

/** The direction a prototype URL shows, or undefined on the `/prototype` index. */
export const directionOf = (pathname: string): Direction | undefined => {
  const segment = pathname.split("/")[2];
  return isDirection(segment) ? segment : undefined;
};

/** The same page (home or category) in another direction. */
export const switchDirection = (pathname: string, to: Direction): string => {
  const [, , , category] = pathname.split("/");
  return category ? categoryHref(to, category) : homeHref(to);
};
