import { contentFor, Locales } from "@mso-site/core/content";
import type { MetadataRoute } from "next";
import { localizedPath } from "~/lib/i18n";
import { indexable, languageAlternates, siteUrl } from "~/lib/site";

const pathsFor = (locale: (typeof Locales)[number]) => {
  const { services } = contentFor(locale);
  return [
    "/",
    "/services",
    ...services.map(({ slug }) => `/services/${slug}`),
    "/work",
    "/process",
    "/about",
    "/faq",
    "/contact",
    "/privacy",
    "/legal",
  ];
};

export default function sitemap(): MetadataRoute.Sitemap {
  if (!indexable) return [];
  const paths = pathsFor("en");
  return Locales.flatMap((locale) =>
    paths.map((path) => ({
      url: new URL(localizedPath(locale, path), siteUrl).href,
      alternates: { languages: languageAlternates(path, siteUrl) },
    })),
  );
}
