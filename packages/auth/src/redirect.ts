/**
 * Post-sign-in redirect targets. Only same-origin relative paths are allowed, so a
 * crafted `?redirect_url=` can never bounce a freshly signed-in user to another
 * site. Client-safe and dependency-free.
 */

export const MAX_REDIRECT_LENGTH = 2048;

// oxlint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F\\]/;

export interface SafeRedirectOptions {
  /**
   * This app's own origin (`https://app.example`). When given, an absolute URL on
   * exactly that origin — which is how Clerk hands back a return URL — is reduced
   * to its path. Any other absolute URL still falls back.
   */
  readonly origin?: string | undefined;
}

const sameOriginPath = (value: string, origin: string | undefined): string | null => {
  if (origin === undefined || !/^https?:\/\//i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.origin === new URL(origin).origin ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch {
    return null;
  }
};

/**
 * A path a browser will resolve on this origin: one leading slash, never two, no
 * backslash and no control character — checked on the raw text and on its
 * percent-decoding, so `%2F%2F` and `%5C` cannot smuggle either in.
 */
const isPlainPath = (candidate: string): boolean => {
  let decoded: string;
  try {
    decoded = decodeURIComponent(candidate);
  } catch {
    return false;
  }
  return [candidate, decoded].every(
    (form) => form.startsWith("/") && !form.startsWith("//") && !UNSAFE_CHARACTERS.test(form),
  );
};

const BASE = "https://same-origin.invalid";

/**
 * `value` when it is a plain absolute path on this origin (`/account?tab=keys`),
 * otherwise `fallback`. Rejects scheme-relative (`//evil`), backslash tricks
 * (`/\evil`), encoded variants of either, schemes, and control characters.
 *
 * The check runs twice: on the input, and again on the path `URL` resolves it to.
 * Resolution collapses dot segments, so `/.//evil`, `/a/..//evil` and their
 * encoded forms only turn into `//evil` *after* parsing — the second check is the
 * one that catches them.
 */
export const safeRedirectPath = (
  value: unknown,
  fallback = "/",
  options: SafeRedirectOptions = {},
): string => {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_REDIRECT_LENGTH) {
    return fallback;
  }
  const own = sameOriginPath(value, options.origin);
  if (own !== null) return safeRedirectPath(own, fallback);
  if (!isPlainPath(value)) return fallback;
  let resolved: string;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return fallback;
    resolved = `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
  return isPlainPath(resolved) ? resolved : fallback;
};
