import {
  DEFAULT_STRIPE_TOLERANCE_SECONDS,
  STRIPE_SIGNATURE_HEADER,
  type VerifiedStripeWebhook,
  verifyStripeWebhook,
} from "@repo/payments";
import { Either } from "effect";
import type { WebhookAdapter } from "../define";

/**
 * Stripe deliveries: the `stripe-signature` header, parsed strictly and verified
 * by `@repo/payments`' `verifyStripeWebhook`. The ledger key is the event's own
 * `evt_…` id, which Stripe repeats on every retry.
 *
 * `decode` turns the verified JSON into the event the handler wants and decides
 * what is ignored — `decodeBillingEvent` for billing.
 */
export interface StripeWebhookEvent {
  readonly eventId: string;
  readonly eventType: string;
}

export const stripeWebhook = <E extends StripeWebhookEvent>(options: {
  readonly decode: (json: unknown) => Either.Either<E, string>;
  readonly toleranceSeconds?: number;
}): WebhookAdapter<VerifiedStripeWebhook, E> => ({
  provider: "stripe",
  hasSignatureHeaders: (headers) => (headers.get(STRIPE_SIGNATURE_HEADER)?.trim() ?? "") !== "",
  verify: ({ rawBody, headers, secret, now }) =>
    verifyStripeWebhook({
      payload: rawBody,
      signature: headers.get(STRIPE_SIGNATURE_HEADER) ?? "",
      secret,
      now,
      toleranceSeconds: options.toleranceSeconds ?? DEFAULT_STRIPE_TOLERANCE_SECONDS,
    }),
  parse: ({ verified }) =>
    verified.json === undefined ? Either.left("invalid_json") : options.decode(verified.json),
  eventId: (event) => event.eventId,
  eventType: (event) => event.eventType,
});
