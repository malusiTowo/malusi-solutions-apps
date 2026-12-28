/**
 * Post-sign-in redirect targets. Only same-origin relative paths are allowed, so a
 * crafted `?redirect_url=` can never bounce a freshly signed-in user to another
 * site. Client-safe and dependency-free.
 */

export const MAX_REDIRECT_LENGTH = 2048;

// oxlint-disable-next-line no-control-regex
const UNSAFE_CHARACTERS = /[\u0000-\u001F\u007F\\]/;

/**
 * `value` when it is a plain absolute path on this origin (`/account?tab=keys`),
 * otherwise `fallback`. Rejects scheme-relative (`//evil`), backslash tricks
 * (`/\evil`), encoded variants of either, schemes, and control characters.
 */
export const safeRedirectPath = (value: unknown, fallback = "/"): string => {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_REDIRECT_LENGTH) {
    return fallback;
  }
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  for (const candidate of [value, decoded]) {
    if (!candidate.startsWith("/") || candidate.startsWith("//")) return fallback;
    if (UNSAFE_CHARACTERS.test(candidate)) return fallback;
  }
  // Resolve against a throwaway origin: anything that escapes it was not relative.
  try {
    const url = new URL(value, "https://same-origin.invalid");
    if (url.origin !== "https://same-origin.invalid") return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
};
