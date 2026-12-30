/**
 * Runtime fallback recorder. Logs locale + key only (never visitor input).
 * The API layer also sends this to Sentry with the same fingerprint.
 */
export const reportMissingTranslation = (locale: string, key: string): void => {
  console.warn(JSON.stringify({ event: "missing_translation", locale, key }));
};
