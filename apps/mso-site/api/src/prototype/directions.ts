import type { ServiceSlug } from "@mso-site/core/content";

export const directions = [
  {
    slug: "register",
    name: "Register",
    basis: "Clean enterprise",
    summary:
      "White, ruled and exact. Services read as a table, and visitors pick what they need in the first screen.",
  },
  {
    slug: "stack",
    name: "Stack",
    basis: "Bold tech",
    summary:
      "Midnight blue with wide, heavy type. The four services are layers of one 3D object that visitors take apart.",
  },
  {
    slug: "studio",
    name: "Studio",
    basis: "Warm studio",
    summary:
      "Marigold, oxblood and cut paper. Work leads the page, and the first screen is a sentence to finish.",
  },
  {
    slug: "poster",
    name: "Poster",
    basis: "Loud and typographic",
    summary:
      "Hot red and black, with no pictures. Every headline stretches to fill the screen, and so do the buttons.",
  },
  {
    slug: "still",
    name: "Still",
    basis: "Quiet and photographic",
    summary:
      "Fog grey, glass and walnut. Fine, light type and still-life photography, hung like a small gallery.",
  },
  {
    slug: "playset",
    name: "Playset",
    basis: "Bright and playful",
    summary:
      "A wall of rounded tiles in lilac, pink and green, with chunky toy blocks to pick up and throw.",
  },
  {
    slug: "signal",
    name: "Signal",
    basis: "Kinetic display",
    summary:
      "A black flip-dot board, like the front of a bus, that spells out and draws each service in moving dots.",
  },
  {
    slug: "horizon",
    name: "Horizon",
    basis: "Calm and painted",
    summary:
      "One painted valley, from morning to night as the page goes on. Visitors start by typing what slows them down.",
  },
] as const;

export type Direction = (typeof directions)[number];
export type DirectionSlug = Direction["slug"];

export const findDirection = (slug: string): Direction | undefined =>
  directions.find((direction) => direction.slug === slug);

export const paths = (direction: DirectionSlug) => {
  const home = `/prototype/${direction}`;
  return {
    home,
    section: (id: "services" | "work" | "process" | "faq") => `${home}#${id}`,
    service: (slug: ServiceSlug) => `${home}/services/${slug}`,
    contact: (service?: ServiceSlug) =>
      service === undefined ? `${home}/contact` : `${home}/contact?service=${service}`,
  };
};

export const navItems = [
  { id: "services", label: "Services" },
  { id: "work", label: "Work" },
  { id: "process", label: "Process" },
  { id: "faq", label: "FAQ" },
] as const;
