import type { SiteContentSource } from "../schema";
import { categories } from "./categories";
import { items } from "./items";
import { profile } from "./profile";
import { settings } from "./settings";

export const siteContentSource: SiteContentSource = { settings, profile, categories, items };
