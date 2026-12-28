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
