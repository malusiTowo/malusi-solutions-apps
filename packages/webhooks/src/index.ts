/**
 * Generic webhook pipeline and processed-events ledger. Product-agnostic and
 * table-free: a product supplies its `webhook_events` table (see
 * `@repo/webhooks/drizzle`) and its handlers.
 *
 * Provider adapters are separate subpaths so a route bundles only its own:
 * `@repo/webhooks/stripe`, `@repo/webhooks/sent`, `@repo/webhooks/clerk`.
 */
export {
  DEFAULT_HANDLER_TIMEOUT,
  DEFAULT_MAX_BODY_BYTES,
  defineWebhook,
  type DefineWebhookOptions,
  type FailureStage,
  logOutcome,
  MAX_EVENT_ID_LENGTH,
  MAX_EVENT_TYPE_LENGTH,
  receiveWebhook,
  type SignatureFailure,
  summarizeCause,
  type WebhookAdapter,
  type WebhookEventContext,
  WebhookHandlerTimeout,
  type WebhookOutcome,
  type WebhookRejection,
  webhookResponse,
  type WebhookRuntime,
  type WebhookVerifyInput,
} from "./define";
export {
  type ClaimHandle,
  type ClaimInput,
  type ClaimResult,
  DEFAULT_LEASE_SECONDS,
  MAX_LEDGER_ERROR_LENGTH,
  truncateError,
  type WebhookEventStatus,
  WebhookEventStatuses,
  WebhookLedger,
  WebhookLedgerError,
  type WebhookLedgerShape,
} from "./ledger";
