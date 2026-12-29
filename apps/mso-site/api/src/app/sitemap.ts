import { contentFor, Locales } from "@mso-site/core/content";
import type { MetadataRoute } from "next";
import { localeHtmlLang, localizedPath } from "~/lib/i18n";
import { indexable, siteUrl } from "~/lib/site";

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
    paths.map((path) => {
      const languages: Record<string, string> = {
        "x-default": new URL(localizedPath("en", path), siteUrl).href,
      };
      for (const code of Locales) {
        languages[localeHtmlLang[code]] = new URL(localizedPath(code, path), siteUrl).href;
      }
      return {
        url: new URL(localizedPath(locale, path), siteUrl).href,
        alternates: { languages },
      };
    }),
  );
}
