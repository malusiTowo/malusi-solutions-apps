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

/** `t=` of a `stripe-signature` header: digits only, so `t=12abc` is not 12. */
const signedTimestamp = (header: string): number | null => {
  const entry = header.split(",").find((part) => part.trim().startsWith("t="));
  const value = entry?.trim().slice(2);
  return value !== undefined && /^\d{1,12}$/.test(value) ? Number(value) : null;
};

/**
 * `Stripe.webhooks.constructEvent` (the SDK's constant-time HMAC check, any one
 * of several `v1` signatures accepted during a rotation), reshaped so a pipeline
 * can tell its outcomes apart without parsing error messages:
 *
 * - `invalid_signature`: a malformed header, no matching signature, a timestamp
 *   that is not a plain integer — or an empty body, which the SDK refuses before
 *   checking the signature. Stripe never sends one.
 * - `stale`: signed, but outside `toleranceSeconds` in *either* direction. The
 *   SDK only rejects old timestamps; a future-dated one is just as suspect.
 * - `Right` with `json: undefined`: signed, but not JSON.
 *
 * Needs no API key — verification is the static `Stripe.webhooks` helper.
 */
export const verifyStripeWebhook = (input: {
  readonly payload: string;
  readonly signature: string;
  readonly secret: string;
  readonly toleranceSeconds?: number;
  readonly now?: Date;
}): Either.Either<VerifiedStripeWebhook, StripeSignatureFailure> => {
  const tolerance = input.toleranceSeconds ?? DEFAULT_STRIPE_TOLERANCE_SECONDS;
  const nowMs = (input.now ?? new Date()).getTime();
  const timestamp = signedTimestamp(input.signature);
  if (timestamp === null) return Either.left("invalid_signature");

  let json: unknown;
  try {
    // Tolerance is checked below, symmetrically. The SDK's one-sided check is
    // disabled with an unreachable bound — it reads `0` as "use the default" —
    // so a stale event is reported as stale, not as a bad signature.
    json = Stripe.webhooks.constructEvent(
      input.payload,
      input.signature,
      input.secret,
      Number.MAX_SAFE_INTEGER,
      undefined,
      nowMs,
    );
  } catch (error) {
    if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
      return Either.left("invalid_signature");
    }
    // Anything else is thrown *after* the signature verified: the body is not
    // JSON, or is a v2 event notification this endpoint does not accept.
    json = undefined;
  }

  if (Math.abs(nowMs / 1000 - timestamp) > tolerance) return Either.left("stale");
  return Either.right({ timestamp, json });
};

export { Stripe };
