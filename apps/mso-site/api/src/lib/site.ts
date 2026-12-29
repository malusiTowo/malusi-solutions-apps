import { company, siteDescription } from "@mso-site/core/content";
import { isIndexable, isPreviewMode, usesLiveServices } from "@mso-site/core/deployment";
import type { Metadata } from "next";
import { env } from "~/env";

const localUrl = "http://localhost:3010";

/** Where canonical links and share images point. Production requires the real address. */
export const siteUrl = new URL(
  env.NEXT_PUBLIC_SITE_URL ??
    (env.VERCEL_URL === undefined ? localUrl : `https://${env.VERCEL_URL}`),
);

export const indexable = isIndexable(env);
export const previewMode = isPreviewMode(env);
export const analyticsAvailable =
  usesLiveServices(env) && env.NEXT_PUBLIC_POSTHOG_KEY !== undefined;

/** Title, description, canonical address and share card for one page. */
export const pageMetadata = (page: {
  readonly path: string;
  readonly title?: string;
  readonly description?: string;
}): Metadata => {
  const title = page.title ?? `${company.name}: software that fits the way you work`;
  const description = page.description ?? siteDescription;
  return {
    title: page.title === undefined ? { absolute: title } : title,
    description,
    alternates: { canonical: page.path },
    openGraph: {
      type: "website",
      siteName: company.name,
      locale: "en",
      url: page.path,
      title,
      description,
      images: [{ url: "/share.png", width: 1200, height: 630, alt: `${company.name} toy blocks` }],
    },
    twitter: { card: "summary_large_image" },
  };
};
