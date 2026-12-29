import type { ServiceSlug } from "@mso-site/core/content";
import type { Locale } from "~/lib/i18n";
import { DEFAULT_LOCALE, localizedPath } from "~/lib/i18n";

export const navHrefs = [
  "/services",
  "/work",
  "/process",
  "/about",
  "/faq",
] as const;

export type NavHref = (typeof navHrefs)[number];

export const navItemsFor = (
  locale: Locale,
  labels: Readonly<{
    services: string;
    work: string;
    process: string;
    about: string;
    faq: string;
  }>,
) =>
  [
    { href: localizedPath(locale, "/services"), label: labels.services },
    { href: localizedPath(locale, "/work"), label: labels.work },
    { href: localizedPath(locale, "/process"), label: labels.process },
    { href: localizedPath(locale, "/about"), label: labels.about },
    { href: localizedPath(locale, "/faq"), label: labels.faq },
  ] as const;

export const servicePath = (locale: Locale, slug: ServiceSlug) =>
  localizedPath(locale, `/services/${slug}`);

/** The contact page, with the service already chosen when there is one. */
export const contactPath = (locale: Locale, service?: ServiceSlug) => {
  const path = localizedPath(locale, "/contact");
  return service === undefined ? path : `${path}?service=${service}`;
};

/** @deprecated Prefer locale-aware helpers. English-only paths for older call sites. */
export const navItems = navItemsFor(DEFAULT_LOCALE, {
  services: "Services",
  work: "Work",
  process: "Process",
  about: "About",
  faq: "FAQ",
});
