import { services } from "@mso-site/core/content";
import type { MetadataRoute } from "next";
import { contactPath, navItems, servicePath } from "~/lib/routes";
import { indexable, siteUrl } from "~/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexable) return [];
  return [
    "/",
    ...navItems.map(({ href }) => href),
    ...services.map(({ slug }) => servicePath(slug)),
    contactPath(),
    "/privacy",
    "/legal",
  ].map((path) => ({ url: new URL(path, siteUrl).href }));
}
