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

const sessionCookie = (cookie: string | null): boolean =>
  cookie !== null &&
  cookie.split(";").some((part) => /^\s*(__session|__client_uat)(_[A-Za-z0-9-]+)?=/.test(part));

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
