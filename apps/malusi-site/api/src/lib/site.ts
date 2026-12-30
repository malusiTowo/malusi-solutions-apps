import { buildSite } from "@malusi-site/core/content";
import { siteContentSource } from "@malusi-site/core/content/data";
import { isProduction, resolveSiteUrl } from "@malusi-site/core/deployment";
import type { Metadata } from "next";
import { env } from "~/env";

export const site = buildSite(siteContentSource);

export const siteUrl = resolveSiteUrl(env, site.settings.siteUrl);

/** Only the production deployment belongs in search results. */
export const indexable = isProduction(env);

/** Description, canonical address and share card for one page. Next adds the share image. */
export const pageMetadata = ({
  path,
  title,
  description,
}: {
  readonly path: string;
  readonly title: string;
  readonly description: string;
}): Metadata => ({
  description,
  alternates: { canonical: path },
  openGraph: { type: "website", siteName: site.profile.name, url: path, title, description },
  twitter: { card: "summary_large_image" },
});
