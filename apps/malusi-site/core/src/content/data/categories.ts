import type { SiteContentSource } from "../schema";
import { toSupply } from "./placeholder";

/** Add a category here, then give it items in `items.ts`. No page component changes. */
export const categories: SiteContentSource["categories"] = [
  {
    slug: "companies",
    title: "Companies",
    description: toSupply("Companies intro"),
    icon: "arches",
    layout: "links",
    order: 1,
    visible: true,
  },
  {
    slug: "films",
    title: "Films",
    description: toSupply("Films intro"),
    icon: "halves",
    layout: "grid",
    order: 2,
    visible: true,
  },
  {
    slug: "photography",
    title: "Photography",
    description: toSupply("Photography intro"),
    icon: "aperture",
    layout: "gallery",
    order: 3,
    visible: true,
  },
  {
    slug: "music",
    title: "Music",
    description: toSupply("Music intro"),
    icon: "levels",
    layout: "list",
    order: 4,
    visible: true,
  },
  {
    slug: "hobbies",
    title: "Hobbies",
    description: toSupply("Hobbies intro"),
    icon: "flower",
    layout: "grid",
    order: 5,
    visible: true,
  },
];
