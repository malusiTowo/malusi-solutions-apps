import { createHmac, timingSafeEqual } from "node:crypto";
import { Either } from "effect";
import Stripe from "stripe";

/**
 * Generic Stripe helpers: a client factory, a checkout-session helper, and
 * webhook signature verification. Product-specific prices/products are passed
 * in by callers — none are defined here.
 */

export function createStripeClient(secretKey: string): Stripe {
  return new Stripe(secretKey, { typescript: true });
}

export interface CheckoutSessionInput {
  readonly priceId: string;
  readonly quantity?: number;
  readonly mode?: Stripe.Checkout.SessionCreateParams.Mode;
  readonly successUrl: string;
  readonly cancelUrl: string;
  readonly customerId?: string;
  readonly clientReferenceId?: string;
  readonly metadata?: Record<string, string>;
}

export async function createCheckoutSession(
  stripe: Stripe,
  input: CheckoutSessionInput,
): Promise<{ id: string; url: string | null }> {
  const session = await stripe.checkout.sessions.create({
    mode: input.mode ?? "subscription",
    line_items: [{ price: input.priceId, quantity: input.quantity ?? 1 }],
    success_url: input.successUrl,
    cancel_url: input.cancelUrl,
    customer: input.customerId,
    client_reference_id: input.clientReferenceId,
    metadata: input.metadata,
  });
  return { id: session.id, url: session.url };
}

/**
 * Verify + parse a Stripe webhook. Throws if the signature is invalid. Use the
 * raw request body (string/Buffer), not the parsed JSON.
 */
export function constructWebhookEvent(
  stripe: Stripe,
  payload: string | Buffer,
  signature: string,
  webhookSecret: string,
): Stripe.Event {
  return stripe.webhooks.constructEvent(payload, signature, webhookSecret);
}

// -- verification as a value -------------------------------------------------------

export const STRIPE_SIGNATURE_HEADER = "stripe-signature";
export const DEFAULT_STRIPE_TOLERANCE_SECONDS = 300;

export type StripeSignatureFailure = "invalid_signature" | "stale";

export interface VerifiedStripeWebhook {
  /** The signed `t=` of the header, UNIX seconds. */
  readonly timestamp: number;
  /**
   * The parsed body, or `undefined` when the signature verified but the body is
   * not JSON. Stripe never sends that; a caller should acknowledge and drop it.
   */
  readonly json: unknown;
}

/** Stripe sends `t` once; anything near this many elements is not a Stripe header. */
const MAX_SIGNATURE_ELEMENTS = 32;
const SCHEME = /^[a-z][a-z0-9]{0,15}$/;
const TIMESTAMP = /^\d{1,12}$/;
/** HMAC-SHA256, hex: 32 bytes. */
const V1 = /^[0-9a-f]{64}$/i;

export interface StripeSignatureHeader {
  readonly timestamp: number;
  /** Every `v1` signature, decoded to 32 bytes each. Several arrive during a rotation. */
  readonly signatures: ReadonlyArray<Buffer>;
}

/**
 * Parse a `stripe-signature` header strictly, once, so freshness and the HMAC
 * can only ever be checked against the same `t`.
 *
 * `t=<digits>,v1=<64 hex>[,v1=…][,v0=…]`: exactly one `t`, at least one `v1`,
 * every `v1` well-formed. A duplicate `t`, an empty or malformed `v1`, an empty
 * element or a `key=value` that is not one is `null` — the whole header is
 * refused rather than the odd part skipped, because an attacker controls it.
 * Other schemes (`v0`) are ignored, never verified against.
 */
export const parseStripeSignature = (header: string): StripeSignatureHeader | null => {
  const elements = header.split(",");
  if (elements.length > MAX_SIGNATURE_ELEMENTS) return null;
  let timestamp: number | null = null;
  const signatures: Array<Buffer> = [];
  for (const raw of elements) {
    const element = raw.trim();
    const eq = element.indexOf("=");
    if (eq <= 0) return null;
    const scheme = element.slice(0, eq);
    const value = element.slice(eq + 1);
    if (!SCHEME.test(scheme)) return null;
    if (scheme === "t") {
      if (timestamp !== null || !TIMESTAMP.test(value)) return null;
      timestamp = Number(value);
    } else if (scheme === "v1") {
      if (!V1.test(value)) return null;
      signatures.push(Buffer.from(value, "hex"));
    }
  }
  return timestamp === null || signatures.length === 0 ? null : { timestamp, signatures };
};

/**
 * Verify a Stripe webhook as a value, fail-closed:
 *
 * - `invalid_signature`: a header `parseStripeSignature` refuses, or no `v1`
 *   matching HMAC-SHA256(secret, `${t}.${payload}`), compared in constant time.
 * - `stale`: signed, but `t` is outside `toleranceSeconds` in either direction.
 *   The `t` checked is the one the HMAC covered — the header has only one.
 * - `Right`: verified. `json` is the parsed body, or `undefined` when it is not
 *   JSON; parsing happens only after verification and can never turn a failed
 *   verification into a success.
 *
 * Implemented with `node:crypto` rather than the SDK's `constructEvent`, whose
 * header parsing keeps the last of duplicate `t`s and throws untyped errors on
 * some malformed headers, so its outcomes cannot be told apart safely. Needs no
 * API key. `constructWebhookEvent` above is unchanged for existing callers.
 */
export const verifyStripeWebhook = (input: {
  readonly payload: string;
  readonly signature: string;
  readonly secret: string;
  readonly toleranceSeconds?: number;
  readonly now?: Date;
}): Either.Either<VerifiedStripeWebhook, StripeSignatureFailure> => {
  const header = parseStripeSignature(input.signature);
  if (header === null || input.secret === "") return Either.left("invalid_signature");

  const expected = createHmac("sha256", input.secret)
    .update(`${header.timestamp}.${input.payload}`, "utf8")
    .digest();
  // Every candidate is checked, so timing does not reveal which one matched.
  let matched = false;
  for (const candidate of header.signatures) {
    if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) {
      matched = true;
    }
  }
  if (!matched) return Either.left("invalid_signature");

  const tolerance = input.toleranceSeconds ?? DEFAULT_STRIPE_TOLERANCE_SECONDS;
  const nowSeconds = (input.now ?? new Date()).getTime() / 1000;
  if (Math.abs(nowSeconds - header.timestamp) > tolerance) return Either.left("stale");

  let json: unknown;
  try {
    json = JSON.parse(input.payload);
  } catch {
    json = undefined;
  }
  return Either.right({ timestamp: header.timestamp, json });
};

export { Stripe };
