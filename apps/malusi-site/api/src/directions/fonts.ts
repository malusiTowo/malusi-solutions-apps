import {
  Alegreya_Sans,
  Anybody,
  Bricolage_Grotesque,
  Caprasimo,
  Castoro,
  Castoro_Titling,
  Darumadrop_One,
  Dela_Gothic_One,
  Familjen_Grotesk,
  Gabarito,
  Geologica,
  Handjet,
  Lexend,
  Onest,
  Poiret_One,
  Shantell_Sans,
  Sofia_Sans,
  Unbounded,
} from "next/font/google";
import type { Direction } from "./directions";

// Self-hosted at build time. Not preloaded: a visitor sees one direction at a time.
const sofia = Sofia_Sans({ subsets: ["latin"], variable: "--font-display", preload: false });

const poiret = Poiret_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  preload: false,
});
const alegreya = Alegreya_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-text",
  preload: false,
});

const caprasimo = Caprasimo({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  preload: false,
});
const familjen = Familjen_Grotesk({
  subsets: ["latin"],
  variable: "--font-text",
  preload: false,
});

const handjet = Handjet({
  subsets: ["latin"],
  axes: ["ELGR", "ELSH"],
  variable: "--font-display",
  preload: false,
});
const geologica = Geologica({ subsets: ["latin"], variable: "--font-text", preload: false });

const anybody = Anybody({
  subsets: ["latin"],
  axes: ["wdth"],
  variable: "--font-display",
  preload: false,
});

const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-display", preload: false });
const lexend = Lexend({ subsets: ["latin"], variable: "--font-text", preload: false });

const dela = Dela_Gothic_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  preload: false,
});
const onest = Onest({ subsets: ["latin"], variable: "--font-text", preload: false });

const gabarito = Gabarito({ subsets: ["latin"], variable: "--font-display", preload: false });

const daruma = Darumadrop_One({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  preload: false,
});
const shantell = Shantell_Sans({
  subsets: ["latin"],
  axes: ["BNCE", "INFM"],
  variable: "--font-text",
  preload: false,
});

const castoroTitling = Castoro_Titling({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-display",
  preload: false,
});
const castoro = Castoro({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-text",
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
  metro: sofia.variable,
  daylight: `${poiret.variable} ${alegreya.variable}`,
  crate: `${caprasimo.variable} ${familjen.variable}`,
  desktop: `${handjet.variable} ${geologica.variable}`,
  stretch: anybody.variable,
  mercury: `${unbounded.variable} ${lexend.variable}`,
  quilt: `${dela.variable} ${onest.variable}`,
  town: gabarito.variable,
  zine: `${daruma.variable} ${shantell.variable}`,
  postage: `${castoroTitling.variable} ${castoro.variable}`,
  playful: bricolage.variable,
};
