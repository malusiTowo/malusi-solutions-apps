import { runtime as appRuntime } from "@habitual/core";
import { handleStripeEvent } from "@habitual/core/billing";
import { decodeBillingEvent } from "@repo/payments";
import { defineWebhook } from "@repo/webhooks";
import { stripeWebhook } from "@repo/webhooks/stripe";
import { env } from "~/env";

// Node runtime: signature verification uses Node crypto.
export const runtime = "nodejs";

/**
 * Stripe billing webhooks: checkout completion and subscription changes, synced
 * into subscriptions and entitlements. `defineWebhook` owns verification, the
 * processed-events ledger and the status codes; 501 until both the signing
 * secret and the API key (needed to re-fetch subscriptions) are set.
 */
export const POST = defineWebhook({
  ...stripeWebhook({ decode: decodeBillingEvent }),
  secret: env.STRIPE_WEBHOOK_SECRET,
  enabled: env.STRIPE_SECRET_KEY !== undefined,
  runtime: appRuntime,
  handle: handleStripeEvent,
});
