import { runtime as appRuntime } from "@habitual/core";
import { handleSentEvent } from "@habitual/core/sms";
import { defineWebhook } from "@repo/webhooks";
import { sentWebhook } from "@repo/webhooks/sent";
import { env } from "~/env";

// Node runtime: signature verification uses `node:crypto`.
export const runtime = "nodejs";

/**
 * Sent.dm webhook receiver — delivery status and inbound messages. The ledger
 * drops redeliveries of a processed event; the rank-guarded upsert behind
 * `handleSentEvent` still orders the ones that arrive out of sequence.
 */
export const POST = defineWebhook({
  ...sentWebhook(),
  secret: env.SENT_DM_WEBHOOK_SECRET,
  runtime: appRuntime,
  handle: handleSentEvent,
});
