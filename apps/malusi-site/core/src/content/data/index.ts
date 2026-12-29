import type { SiteContentSource } from "../schema";
import { categories } from "./categories";
import { items } from "./items";
import { profile, settings } from "./profile";

export const siteContentSource: SiteContentSource = { settings, profile, categories, items };
