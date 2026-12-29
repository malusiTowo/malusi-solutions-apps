import type { CategoryIcon } from "@malusi-site/core/content";
import type { CSSProperties } from "react";

/**
 * The Crate theme, and the only place a colour is written down. Stylesheets read these as
 * custom properties; share images, which cannot, read them directly.
 */
export const palette = {
  ground: "#2a130b",
  ink: "#ffe9c7",
  muted: "#e6c08f",
  line: "#6b3b22",
  vinyl: "#120806",
  gold: "#f7b32b",
  orange: "#f58a1f",
  coral: "#e4572e",
  red: "#b3202c",
  teal: "#0f7173",
} as const;

/** Text on `ground` is always `figure`, which `crate.test.ts` holds to WCAG AA. */
export interface Sleeve {
  readonly ground: string;
  readonly figure: string;
  readonly accent: string;
  /** The label on the sleeve's record. It has to stand out from black vinyl. */
  readonly label: string;
}

export const sleeves: Readonly<Record<CategoryIcon, Sleeve>> = {
  arches: { ground: palette.gold, figure: "#9a1622", accent: palette.ground, label: palette.red },
  halves: {
    ground: palette.teal,
    figure: palette.ink,
    accent: palette.orange,
    label: palette.orange,
  },
  aperture: { ground: "#f4a6a0", figure: "#6e1423", accent: palette.gold, label: palette.gold },
  levels: {
    ground: palette.coral,
    figure: palette.ground,
    accent: palette.ink,
    label: palette.ink,
  },
  flower: { ground: "#b8c480", figure: "#0f4c4d", accent: palette.coral, label: palette.coral },
};

const artworks = Object.keys(sleeves) as Array<CategoryIcon>;

/** A category's artwork: the one it names, or one by position so that none goes without. */
export const iconFor = (
  category: { readonly icon?: CategoryIcon | undefined },
  position: number,
): CategoryIcon => category.icon ?? artworks[position % artworks.length] ?? "arches";

const customProperties = (prefix: string, values: object) =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [`--${prefix}${name}`, value]),
  ) as CSSProperties;

export const paletteStyle = customProperties("", palette);

/** Sets `--sleeve-*` for everything drawn in a category's colours. */
export const sleeveStyle = (icon: CategoryIcon): CSSProperties =>
  customProperties("sleeve-", sleeves[icon]);
