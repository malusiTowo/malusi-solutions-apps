import {
  DEFAULT_TOLERANCE_SECONDS,
  isFreshTimestamp,
  parseEvent,
  readWebhookHeaders,
  type SmsWebhookEvent,
  verifySignature,
  type WebhookHeaders,
} from "@repo/sms/webhook";
import { Either } from "effect";
import type { WebhookAdapter } from "../define";

/**
 * Sent.dm deliveries: `x-webhook-*` headers, HMAC over `${id}.${timestamp}.${body}`.
 * The ledger key is the signed `x-webhook-id`, which Sent repeats on every
 * redelivery of one event.
 */
export const sentWebhook = (
  options: { readonly toleranceSeconds?: number } = {},
): WebhookAdapter<WebhookHeaders, SmsWebhookEvent> => ({
  provider: "sent",
  hasSignatureHeaders: (headers) => readWebhookHeaders(headers) !== null,
  verify: ({ rawBody, headers, secret, now }) => {
    const signed = readWebhookHeaders(headers);
    if (signed === null || !verifySignature({ rawBody, headers: signed, secret })) {
      return Either.left("invalid_signature");
    }
    // Signature first, so an unsigned request learns nothing about timing.
    if (
      !isFreshTimestamp(
        signed.timestamp,
        options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS,
        now,
      )
    ) {
      return Either.left("stale");
    }
    return Either.right(signed);
  },
  parse: ({ rawBody }) => Either.mapLeft(parseEvent(rawBody), () => "unknown_event"),
  eventId: (_event, verified) => verified.id,
  eventType: (event) => `${event.field}:${event.event}`,
});
