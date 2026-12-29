import { type SiteTheme, SiteThemes } from "@malusi-site/core/content";

export const directions = SiteThemes;
export type Direction = SiteTheme;

export const directionInfo: Record<Direction, { label: string; name: string; summary: string }> = {
  metro: {
    label: "Metro",
    name: "Interchange",
    summary:
      "A transit map. Every interest is a line, every entry a station, Malusi the interchange.",
  },
  daylight: {
    label: "Daylight",
    name: "Dawn to Dark",
    summary: "One illustrated landscape. Scrolling walks it from first light to a starry night.",
  },
  crate: {
    label: "Crate",
    name: "Record Crate",
    summary: "Interests pressed as records. Flip through 3D sleeves, then slide the disc out.",
  },
  desktop: {
    label: "Desktop",
    name: "Desktop",
    summary: "A small pretend computer with icons, windows to drag and a file browser.",
  },
  stretch: {
    label: "Stretch",
    name: "Big Stretch",
    summary: "Nothing but type. Words fill the screen and stretch like rubber as you point.",
  },
  mercury: {
    label: "Mercury",
    name: "Mercury",
    summary: "Liquid chrome on pearl. Interests orbit the name as droplets that melt together.",
  },
  quilt: {
    label: "Quilt",
    name: "Quilt",
    summary: "The page is a patchwork of geometric tiles that turn and never look the same twice.",
  },
  town: {
    label: "Town",
    name: "Small Town",
    summary: "An isometric town with a building per interest. Step inside to see every room.",
  },
  zine: {
    label: "Zine",
    name: "Two-Ink Zine",
    summary:
      "Pink and blue ink on yellow paper: cut, taped, halftoned and slightly out of register.",
  },
  postage: {
    label: "Postage",
    name: "First Class",
    summary: "An airmail envelope and a sheet of finely engraved stamps, one issue per interest.",
  },
  playful: {
    label: "Playful",
    name: "Playful modular",
    summary: "A bento board of colour blocks, each with its own small moving part.",
  },
};

/** Position in the comparison, counted from 1. The same number shows everywhere. */
export const numberOf = (direction: Direction) => directions.indexOf(direction) + 1;

/** The direction `step` places along, wrapping at both ends. */
export const neighbour = (direction: Direction, step: 1 | -1): Direction =>
  directions[(directions.indexOf(direction) + step + directions.length) % directions.length] ??
  direction;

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
