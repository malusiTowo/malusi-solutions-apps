import { Archivo, Bricolage_Grotesque, Newsreader, Schibsted_Grotesk } from "next/font/google";
import type { Direction } from "./directions";

// Self-hosted at build time. Not preloaded: a visitor sees one direction at a time.
const newsreader = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-display",
  preload: false,
});
const schibsted = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-text",
  preload: false,
});
const archivo = Archivo({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-display",
  preload: false,
});
const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz", "wdth"],
  variable: "--font-display",
  preload: false,
});

/** Class names that define `--font-display` (and `--font-text`) for a direction. */
export const directionFonts: Record<Direction, string> = {
  editorial: `${newsreader.variable} ${schibsted.variable}`,
  gallery: archivo.variable,
  playful: bricolage.variable,
};
