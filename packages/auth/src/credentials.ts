import { API_KEY_PREFIX } from "./api-key-format";

/**
 * What a request presents, decided from its headers alone and before anything is
 * verified. Distinguishing "nothing" from "something that turned out to be bad" is
 * what lets the authenticator stay quiet about anonymous traffic and still record
 * every failed verification.
 */
export type Credentials =
  | { readonly kind: "none" }
  /** A Clerk session JWT, as a bearer token or the `__session` cookie. Clerk reads it off the request. */
  | { readonly kind: "session" }
  | { readonly kind: "api_key"; readonly token: string }
  | { readonly kind: "malformed"; readonly reason: MalformedReason };

export type MalformedReason = "empty_bearer" | "unsupported_scheme" | "ambiguous";

const BEARER = /^bearer(?:\s+(.*))?$/i;

const SESSION_COOKIE = /^__session(_[A-Za-z0-9-]+)?$/;
const CLIENT_UAT_COOKIE = /^__client_uat(_[A-Za-z0-9-]+)?$/;

/**
 * Whether the cookies carry a Clerk session worth verifying. `__client_uat=0` is
 * how Clerk marks a signed-out browser, so when every `__client_uat` says so the
 * request is anonymous — a leftover `__session` from before sign-out included —
 * rather than a failed verification.
 */
const sessionCookie = (cookie: string | null): boolean => {
  if (cookie === null) return false;
  const pairs = cookie.split(";").map((part) => {
    const index = part.indexOf("=");
    return index === -1
      ? { name: part.trim(), value: "" }
      : { name: part.slice(0, index).trim(), value: part.slice(index + 1).trim() };
  });
  const uats = pairs.filter((pair) => CLIENT_UAT_COOKIE.test(pair.name));
  if (uats.length > 0 && uats.every((pair) => pair.value === "0" || pair.value === ""))
    return false;
  return (
    uats.length > 0 || pairs.some((pair) => SESSION_COOKIE.test(pair.name) && pair.value !== "")
  );
};

/**
 * `x-api-key: mso_…` or `Authorization: Bearer mso_…` is an API key; any other
 * bearer token is a session JWT. A request carrying both an `x-api-key` and an
 * `Authorization` header is refused outright rather than having one silently win.
 */
export const readCredentials = (headers: Headers): Credentials => {
  const apiKey = (headers.get("x-api-key") ?? "").trim();
  const authorization = (headers.get("authorization") ?? "").trim();

  if (apiKey !== "" && authorization !== "") return { kind: "malformed", reason: "ambiguous" };
  if (apiKey !== "") return { kind: "api_key", token: apiKey };

  if (authorization !== "") {
    const match = BEARER.exec(authorization);
    if (match === null) return { kind: "malformed", reason: "unsupported_scheme" };
    const token = (match[1] ?? "").trim();
    if (token === "") return { kind: "malformed", reason: "empty_bearer" };
    return token.startsWith(API_KEY_PREFIX) ? { kind: "api_key", token } : { kind: "session" };
  }

  return sessionCookie(headers.get("cookie")) ? { kind: "session" } : { kind: "none" };
};
