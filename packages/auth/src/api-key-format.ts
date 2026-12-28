import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Option, Redacted } from "effect";

/**
 * The API key wire format and its hashing. Pure `node:crypto`, no I/O.
 *
 *   mso_live_<43 base64url chars>     (32 bytes from the CSPRNG, 256 bits)
 *   mso_test_<43 base64url chars>
 *
 * The prefix makes a leaked key recognisable to secret scanners and to people;
 * the body is the secret. Parsing is exact — a wrong prefix, a wrong length or a
 * trailing newline is not "close enough", it is not a key — so garbage is turned
 * away before it costs a database lookup.
 */

export const API_KEY_PREFIX = "mso_";
export const ApiKeyEnvironments = ["live", "test"] as const;
export type ApiKeyEnvironment = (typeof ApiKeyEnvironments)[number];

const SECRET_BYTES = 32;
/** base64url of 32 bytes, unpadded. */
const BODY_LENGTH = 43;
const FORMAT = /^mso_(live|test)_[A-Za-z0-9_-]{43}$/;

export interface ParsedApiKey {
  readonly environment: ApiKeyEnvironment;
  /** `mso_live_` / `mso_test_` — safe to store and display. */
  readonly prefix: string;
  /** Last four characters — safe to store and display. */
  readonly lastFour: string;
}

export const parseApiKey = (token: string): Option.Option<ParsedApiKey> => {
  const match = FORMAT.exec(token);
  if (match === null) return Option.none();
  const environment = match[1] as ApiKeyEnvironment;
  return Option.some({
    environment,
    prefix: `${API_KEY_PREFIX}${environment}_`,
    lastFour: token.slice(-4),
  });
};

export interface GeneratedApiKey extends ParsedApiKey {
  /** The only copy of the secret. Shown to its creator once; never stored or logged. */
  readonly secret: Redacted.Redacted<string>;
}

export const generateApiKey = (environment: ApiKeyEnvironment): GeneratedApiKey => {
  const body = randomBytes(SECRET_BYTES).toString("base64url");
  if (body.length !== BODY_LENGTH) throw new Error("unexpected API key body length");
  const token = `${API_KEY_PREFIX}${environment}_${body}`;
  return {
    environment,
    prefix: `${API_KEY_PREFIX}${environment}_`,
    lastFour: token.slice(-4),
    secret: Redacted.make(token),
  };
};

/**
 * Hex SHA-256 of the key, or HMAC-SHA256 under the server pepper when one is
 * configured. Keys are 256-bit random, so a fast hash is the right tool (there is
 * nothing to brute-force); the pepper means a leaked table alone cannot even be
 * checked against a candidate key.
 *
 * The scheme is per deployment: setting or changing the pepper invalidates every
 * existing key, so set it before the first key is issued.
 */
export const hashApiKey = (
  token: string,
  pepper: Option.Option<Redacted.Redacted<string>>,
): string =>
  Option.match(pepper, {
    onNone: () => createHash("sha256").update(token, "utf8").digest("hex"),
    onSome: (secret) =>
      createHmac("sha256", Redacted.value(secret)).update(token, "utf8").digest("hex"),
  });

/** Constant-time equality of two hex digests. */
export const hashesEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
};

/** How a key is shown after creation: never more than its prefix and last four. */
export const maskApiKey = (key: Pick<ParsedApiKey, "prefix" | "lastFour">): string =>
  `${key.prefix}…${key.lastFour}`;
