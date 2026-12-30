type MissingTranslationReporter = (locale: string, key: string) => void;

/**
 * Runtime fallback recorder. Logs locale + key only (never visitor input).
 * The API layer wraps this to also send a fingerprinted Sentry warning.
 */
export const logMissingTranslation = (locale: string, key: string): void => {
  console.warn(JSON.stringify({ event: "missing_translation", locale, key }));
};

let reporter: MissingTranslationReporter = logMissingTranslation;

/** Point runtime fallbacks at the API reporter (log + Sentry). */
export const setMissingTranslationReporter = (next: MissingTranslationReporter): void => {
  reporter = next;
};

/** Records a missing string. Defaults to the log; the API replaces this with Sentry. */
export const reportMissingTranslation = (locale: string, key: string): void => {
  reporter(locale, key);
};
