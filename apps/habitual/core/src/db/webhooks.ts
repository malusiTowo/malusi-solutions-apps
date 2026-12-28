import type { WebhookLedger } from "@repo/webhooks";
import { layerWebhookLedger } from "@repo/webhooks/drizzle";
import type { Layer } from "effect";
import { Database } from "./client";
import { webhookEvents } from "./schema";

/** The processed-events ledger every Habitual webhook route claims through. */
export const WebhookLedgerLive: Layer.Layer<WebhookLedger, never, Database> = layerWebhookLedger(
  Database,
  webhookEvents,
);
