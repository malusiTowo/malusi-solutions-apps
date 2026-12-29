import type { MetadataRoute } from "next";
import { indexable, siteUrl } from "~/lib/site";

/**
 * Crawling stays allowed on previews on purpose: a crawler has to fetch a page to see
 * the `noindex` that keeps it out of search. Blocking it here would hide that.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    ...(indexable ? { sitemap: new URL("/sitemap.xml", siteUrl).href } : {}),
  };
}
