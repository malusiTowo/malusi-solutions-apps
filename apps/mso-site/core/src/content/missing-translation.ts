/**
 * Runtime fallback recorder. Logs locale + key only (never visitor input).
 * The API layer wraps this to also send a fingerprinted Sentry warning.
 */
export const logMissingTranslation = (locale: string, key: string): void => {
  console.warn(JSON.stringify({ event: "missing_translation", locale, key }));
};

/** @deprecated Prefer `logMissingTranslation`. */
export const reportMissingTranslation = logMissingTranslation;
