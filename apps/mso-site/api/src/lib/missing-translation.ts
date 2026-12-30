import { logMissingTranslation } from "@mso-site/core/content";

/**
 * Runtime fallback: if a string is still missing, use English and warn. Never show
 * a raw key. Fingerprinted by locale and key so Sentry groups duplicates.
 */
export const reportMissingTranslation = (locale: string, key: string): void => {
  logMissingTranslation(locale, key);
  void import("@sentry/nextjs")
    .then((Sentry) => {
      Sentry.captureMessage(`Missing translation: ${locale}.${key}`, {
        level: "warning",
        fingerprint: ["missing-translation", locale, key],
        tags: { locale, translationKey: key },
      });
    })
    .catch(() => {});
};
