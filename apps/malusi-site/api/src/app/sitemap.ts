import type { MetadataRoute } from "next";
import { categoryPath } from "~/lib/routes";
import { indexable, site, siteUrl } from "~/lib/site";

/** Empty anywhere but production, which is the only deployment search engines may list. */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexable) return [];
  return ["/", ...site.categories.map(({ slug }) => categoryPath(slug))].map((path) => ({
    url: new URL(path, siteUrl).href,
  }));
}
