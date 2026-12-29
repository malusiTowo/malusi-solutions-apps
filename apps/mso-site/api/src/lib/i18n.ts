import {
  DEFAULT_LOCALE,
  isLocale,
  type Locale,
  localeHtmlLang,
  localeOpenGraph,
  parseLocale,
} from "@mso-site/core/content";
import { notFound } from "next/navigation";

export { DEFAULT_LOCALE, isLocale, localeHtmlLang, localeOpenGraph, parseLocale };
export type { Locale };

/** Resolve a `[lang]` segment or 404. */
export const requireLocale = (lang: string): Locale => {
  const locale = parseLocale(lang);
  if (locale === undefined) notFound();
  return locale;
};

/** Public path for a locale: English unprefixed, others `/fr/…`. */
export const localizedPath = (locale: Locale, path: string): string => {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  if (locale === DEFAULT_LOCALE) return normalized === "" ? "/" : normalized;
  if (normalized === "/") return `/${locale}`;
  return `/${locale}${normalized}`;
};

/**
 * Strip a leading locale prefix from a pathname. `/fr/services` → `/services`.
 * Unprefixed paths pass through.
 */
export const stripLocalePrefix = (pathname: string): string => {
  const segments = pathname.split("/");
  // ["", "fr", "services"] or ["", "services"]
  if (segments.length > 1 && isLocale(segments[1])) {
    const rest = "/" + segments.slice(2).join("/");
    return rest === "/" ? "/" : rest.replace(/\/$/, "") || "/";
  }
  return pathname || "/";
};

/** Same page in another locale, keeping the query string. */
export const switchLocalePath = (
  locale: Locale,
  pathname: string,
  search = "",
): string => {
  const path = localizedPath(locale, stripLocalePrefix(pathname));
  return `${path}${search}`;
};
