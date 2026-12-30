/**
 * Every word on the site that Malusi may want to change. `../../../api/README.md`
 * says which file holds what.
 */
import { enContent } from "./en";
import { esContent } from "./es";
import { frContent } from "./fr";
import { type Locale, Locales } from "./locales";
import { ServiceSlugs, type ServiceSlug } from "./types";
import type { SiteContent } from "./types";
import { zhContent } from "./zh";

export {
  confirmationEmailCopy,
  confirmationEmailText,
  type ConfirmationEmailCopy,
} from "./confirmation-email";
export * from "./drafts";
export * from "./locales";
export * from "./placeholder";
export {
  BudgetOptions,
  ServiceSlugs,
  type About,
  type BudgetOption,
  type Faq,
  type LegalDocument,
  type Project,
  type Service,
  type ServiceSlug,
  type SiteContent,
  type Testimonial,
} from "./types";
export { LEAD_RETENTION_MONTHS, PRIVACY_POLICY_VERSION } from "./en/legal";
export { reportMissingTranslation } from "./missing-translation";
export { uiFor, type UiDictionary } from "./ui";

const contentByLocale: Readonly<Record<Locale, SiteContent>> = {
  en: enContent,
  fr: frContent,
  es: esContent,
  zh: zhContent,
};

export const contentFor = (locale: Locale): SiteContent => contentByLocale[locale];

const isServiceSlug = (slug: string): slug is ServiceSlug =>
  (ServiceSlugs as readonly string[]).includes(slug);

const serviceMapFor = (locale: Locale) =>
  new Map(contentFor(locale).services.map((service) => [service.slug, service]));

export const findServiceFor = (locale: Locale, slug: string | undefined) =>
  slug !== undefined && isServiceSlug(slug) ? serviceMapFor(locale).get(slug) : undefined;

/** English-only lookup, for callers not yet locale-aware. */
export const findService = (slug: string | undefined) => findServiceFor("en", slug);

// --- Backward compatibility: default English exports ---

const en = enContent;

export const company = en.company;
export const siteDescription = en.siteDescription;
export const services = en.services;
export const projects = en.projects;
export const processSteps = en.processSteps;
export const about = en.about;
export const faqs = en.faqs;
export const testimonials = en.testimonials;
export const budgetLabels = en.budgetLabels;
export const privacyPolicy = en.privacyPolicy;
export const legalNotice = en.legalNotice;

export { Locales };
