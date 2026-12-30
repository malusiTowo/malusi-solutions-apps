import { DEFAULT_LOCALE, parseLocale, type Locale } from "@mso-site/core/content";

/** Best-effort locale for client-only shells (global error, not-found). */
export const readBrowserLocale = (): Locale => {
  if (typeof document !== "undefined") {
    const fromDocument = parseLocale(document.documentElement.getAttribute("data-locale"));
    if (fromDocument !== undefined) return fromDocument;
  }
  if (typeof window !== "undefined") {
    const first = window.location.pathname.split("/").filter(Boolean)[0];
    const fromPath = parseLocale(first);
    if (fromPath !== undefined) return fromPath;
  }
  return DEFAULT_LOCALE;
};
