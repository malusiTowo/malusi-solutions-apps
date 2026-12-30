/**
 * Locales the company website is offered in. English is the default and stays
 * unprefixed in URLs; every other language uses its code as a path prefix.
 */
export const Locales = ["en", "fr", "es", "zh"] as const;
export type Locale = (typeof Locales)[number];

export const DEFAULT_LOCALE: Locale = "en";

const localeSet = new Set<string>(Locales);

export const isLocale = (value: unknown): value is Locale =>
  typeof value === "string" && localeSet.has(value);

/** Accept only an exact locale code. Anything else is unknown. */
export const parseLocale = (value: unknown): Locale | undefined =>
  isLocale(value) ? value : undefined;

/**
 * What a contact submission may claim. An unknown or missing value is stored as
 * English — never trusted for paths or templates without this step.
 */
export const normalizeSubmittedLocale = (value: unknown): Locale =>
  parseLocale(value) ?? DEFAULT_LOCALE;

/**
 * Rows stored before the locale column exist as `null`. Treat those as English.
 * Also normalises any unexpected stored string the same way as a submission.
 */
export const localeFromStored = (value: string | null | undefined): Locale =>
  value == null ? DEFAULT_LOCALE : normalizeSubmittedLocale(value);

/** `<html lang>` and hreflang values. Chinese is Simplified (`zh-Hans`). */
export const localeHtmlLang: Readonly<Record<Locale, string>> = {
  en: "en",
  fr: "fr",
  es: "es",
  zh: "zh-Hans",
};

/** Open Graph locale tags. */
export const localeOpenGraph: Readonly<Record<Locale, string>> = {
  en: "en",
  fr: "fr_FR",
  es: "es_ES",
  zh: "zh_CN",
};

/** Short labels written in each language, for the switcher. */
export const localeNativeNames: Readonly<Record<Locale, string>> = {
  en: "English",
  fr: "Français",
  es: "Español",
  zh: "简体中文",
};

/** Compact desktop switcher labels. Full native names stay the accessible names. */
export const localeShortNames: Readonly<Record<Locale, string>> = {
  en: "EN",
  fr: "FR",
  es: "ES",
  zh: "中文",
};
