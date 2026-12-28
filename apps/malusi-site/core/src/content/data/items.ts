import type { SiteContentSource } from "../schema";
import { placeholderItems } from "./placeholder";

/** Placeholder entries only. The counts show off the layouts; they claim nothing. */
export const items: SiteContentSource["items"] = [
  ...placeholderItems({
    categorySlug: "companies",
    noun: "Company name",
    aspects: ["3:2", "3:2", "3:2"],
    featured: [1],
  }),
  ...placeholderItems({
    categorySlug: "films",
    noun: "Film title",
    aspects: ["16:9", "16:9", "16:9", "16:9"],
    featured: [1],
  }),
  ...placeholderItems({
    categorySlug: "photography",
    noun: "Photo title",
    aspects: ["3:2", "2:3", "4:5", "3:2", "1:1", "2:3", "16:9", "4:5", "3:2"],
    featured: [1, 2],
  }),
  ...placeholderItems({
    categorySlug: "music",
    noun: "Track title",
    aspects: ["1:1", "1:1", "1:1", "1:1", "1:1"],
    featured: [1],
  }),
  ...placeholderItems({
    categorySlug: "hobbies",
    noun: "Hobby",
    aspects: ["4:5", "3:2", "1:1"],
  }),
];
