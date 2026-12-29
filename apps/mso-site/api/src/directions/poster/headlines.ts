import type { ServiceSlug } from "@mso-site/core/content";
import type { FittedText } from "./fit-lines";

/**
 * Every headline, broken into lines and measured in Archivo Black at -0.015em
 * tracking and 0.05em word spacing, so each line fills its container. Re-measure a
 * line if you reword it.
 */
export const headlines: Record<"home" | "closing" | "contact" | ServiceSlug, FittedText> = {
  home: {
    wide: [
      { text: "Software", stretch: 111.5, size: 15 },
      { text: "that does the", stretch: 76.2, size: 15 },
      { text: "heavy lifting", stretch: 79.2, size: 15 },
    ],
    narrow: [
      { text: "Software", stretch: 62, size: 25.03 },
      { text: "that does", stretch: 62, size: 25.21 },
      { text: "the heavy", stretch: 62, size: 25.54 },
      { text: "lifting", stretch: 84, size: 27 },
    ],
  },
  closing: {
    wide: [
      { text: "Tell us what", stretch: 83.5, size: 15 },
      { text: "needs lifting", stretch: 79.5, size: 15 },
    ],
    narrow: [
      { text: "Tell us", stretch: 93, size: 24 },
      { text: "what needs", stretch: 62, size: 21.59 },
      { text: "lifting", stretch: 95.2, size: 24 },
    ],
  },
  contact: {
    wide: [
      { text: "What can we", stretch: 82.2, size: 15.5 },
      { text: "take off", stretch: 125, size: 15.63 },
      { text: "your hands?", stretch: 81.7, size: 15.5 },
    ],
    narrow: [
      { text: "What can we", stretch: 62, size: 19.61 },
      { text: "take off", stretch: 75.2, size: 25 },
      { text: "your hands?", stretch: 62, size: 20.02 },
    ],
  },
  "mobile-apps": {
    wide: [
      { text: "Put the job", stretch: 100.2, size: 14 },
      { text: "in people's", stretch: 108.7, size: 14 },
      { text: "pockets.", stretch: 125, size: 14.94 },
    ],
    narrow: [
      { text: "Put the job", stretch: 62, size: 21.8 },
      { text: "in people's", stretch: 62, size: 22.97 },
      { text: "pockets.", stretch: 73.2, size: 24 },
    ],
  },
  "web-apps": {
    wide: [
      { text: "Give everyone", stretch: 79.7, size: 14 },
      { text: "the same", stretch: 125, size: 14.59 },
      { text: "way in.", stretch: 125, size: 20.11 },
    ],
    narrow: [
      { text: "Give", stretch: 125, size: 31.65 },
      { text: "everyone", stretch: 68.2, size: 24 },
      { text: "the same", stretch: 72, size: 24 },
      { text: "way in.", stretch: 102.2, size: 24 },
    ],
  },
  "ai-automation": {
    wide: [
      { text: "Hand over the", stretch: 79.5, size: 14 },
      { text: "repetitive work.", stretch: 65.7, size: 14 },
      { text: "Keep the decisions.", stretch: 62, size: 13.05 },
    ],
    narrow: [
      { text: "Hand over", stretch: 63, size: 24 },
      { text: "the repetitive", stretch: 62, size: 17.36 },
      { text: "work. Keep", stretch: 62, size: 22.41 },
      { text: "the decisions.", stretch: 62, size: 17.68 },
    ],
  },
  "bespoke-systems": {
    wide: [
      { text: "Software that", stretch: 75.5, size: 14 },
      { text: "fits the way you", stretch: 69, size: 14 },
      { text: "already work.", stretch: 77, size: 14 },
    ],
    narrow: [
      { text: "Software", stretch: 65.2, size: 24 },
      { text: "that fits", stretch: 73.2, size: 24 },
      { text: "the way you", stretch: 62, size: 20.86 },
      { text: "already work.", stretch: 62, size: 16.86 },
    ],
  },
};
