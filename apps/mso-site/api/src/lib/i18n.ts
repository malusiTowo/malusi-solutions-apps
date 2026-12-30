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

/**
 * Collapse a pathname to a same-origin relative path. Protocol-relative URLs,
 * schemes and backslashes are rejected so the switcher cannot open a redirect.
 */
const safePathname = (path: string): string => {
  const trimmed = path.trim();
  if (
    trimmed === "" ||
    trimmed.startsWith("//") ||
    trimmed.includes("://") ||
    trimmed.includes("\\")
  ) {
    return "/";
  }
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withSlash.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";
};

/** Public path for a locale: English unprefixed, others `/fr/…`. */
export const localizedPath = (locale: Locale, path: string): string => {
  const normalized = safePathname(path);
  if (locale === DEFAULT_LOCALE) return normalized;
  if (normalized === "/") return `/${locale}`;
  return `/${locale}${normalized}`;
};

/**
 * Strip a leading locale prefix from a pathname. `/fr/services` → `/services`.
 * Unprefixed paths pass through.
 */
export const stripLocalePrefix = (pathname: string): string => {
  const safe = safePathname(pathname);
  const segments = safe.split("/");
  // ["", "fr", "services"] or ["", "services"]
  if (segments.length > 1 && isLocale(segments[1])) {
    const rest = "/" + segments.slice(2).join("/");
    return rest === "/" ? "/" : rest.replace(/\/$/, "") || "/";
  }
  return safe;
};

/** Same page in another locale, keeping the query string. */
export const switchLocalePath = (locale: Locale, pathname: string, search = ""): string => {
  const path = localizedPath(locale, stripLocalePrefix(pathname));
  const query = search.startsWith("?") || search === "" ? search : `?${search}`;
  return `${path}${query}`;
};
