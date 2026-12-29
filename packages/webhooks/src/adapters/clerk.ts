import {
  type ClerkSyncEvent,
  decodeClerkEvent,
  MAX_WEBHOOK_BODY_BYTES,
  readSvixHeaders,
  type SvixHeaders,
  verifyClerkWebhook,
} from "@repo/auth/webhook";
import { Either } from "effect";
import type { WebhookAdapter } from "../define";

/**
 * Clerk deliveries, signed by Svix. Verification and decoding are
 * `@repo/auth/webhook`'s separable functions; this only wires them into the
 * pipeline. The ledger key is the signed `svix-id`, stable across redeliveries.
 *
 * The ledger complements, not replaces, the sync's own version guards: those
 * make a reordered event harmless, the ledger stops a processed one running again.
 */
export const clerkWebhook = (
  options: { readonly toleranceSeconds?: number } = {},
): WebhookAdapter<SvixHeaders, ClerkSyncEvent> => ({
  provider: "clerk",
  maxBodyBytes: MAX_WEBHOOK_BODY_BYTES,
  hasSignatureHeaders: (headers) => readSvixHeaders(headers) !== null,
  verify: ({ rawBody, headers, secret, now }) =>
    Either.mapLeft(
      verifyClerkWebhook({
        rawBody,
        headers,
        secret,
        now,
        ...(options.toleranceSeconds === undefined
          ? {}
          : { toleranceSeconds: options.toleranceSeconds }),
      }),
      // Headers were checked before the body was read; seeing them missing here
      // means they changed underneath us, which is no valid signature either.
      (error) => (error.reason === "stale" ? "stale" : "invalid_signature"),
    ),
  parse: ({ rawBody, verified }) =>
    Either.mapLeft(
      decodeClerkEvent(rawBody, new Date(Number(verified.timestamp) * 1000)),
      (error) => error.reason,
    ),
  eventId: (_event, verified) => verified.id,
  eventType: (event) => event._tag,
});
