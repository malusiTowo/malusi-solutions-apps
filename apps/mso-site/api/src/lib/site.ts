import { contentFor, Locales, uiFor } from "@mso-site/core/content";
import { isIndexable, isPreviewMode, usesLiveServices } from "@mso-site/core/deployment";
import type { Metadata } from "next";
import { env } from "~/env";
import {
  DEFAULT_LOCALE,
  type Locale,
  localeHtmlLang,
  localeOpenGraph,
  localizedPath,
} from "~/lib/i18n";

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

/** Hreflang map for one path. Pass `origin` to get absolute URLs (sitemap). */
export const languageAlternates = (path: string, origin?: URL): Record<string, string> => {
  const href = (locale: Locale) => {
    const relative = localizedPath(locale, path);
    return origin ? new URL(relative, origin).href : relative;
  };
  const languages: Record<string, string> = { "x-default": href(DEFAULT_LOCALE) };
  for (const locale of Locales) {
    languages[localeHtmlLang[locale]] = href(locale);
  }
  return languages;
};

/** Title, description, canonical address and share card for one page. */
export const pageMetadata = (page: {
  readonly locale: Locale;
  readonly path: string;
  readonly title?: string;
  readonly description?: string;
}): Metadata => {
  const { locale } = page;
  const content = contentFor(locale);
  const ui = uiFor(locale);
  const title = page.title ?? ui.metadata.defaultTitle(content.company.name);
  const description = page.description ?? content.siteDescription;
  const canonical = localizedPath(locale, page.path);
  const alternateLocale = Locales.filter((code) => code !== locale).map(
    (code) => localeOpenGraph[code],
  );
  return {
    title: page.title === undefined ? { absolute: title } : title,
    description,
    alternates: {
      canonical,
      languages: languageAlternates(page.path),
    },
    openGraph: {
      type: "website",
      siteName: content.company.name,
      locale: localeOpenGraph[locale],
      alternateLocale,
      url: canonical,
      title,
      description,
      images: [
        {
          url: "/share.png",
          width: 1200,
          height: 630,
          alt: ui.shell.shareImageAlt,
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
};
