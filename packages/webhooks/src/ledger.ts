import { Context, Data, type Effect } from "effect";

/**
 * The processed-events ledger: one row per `(provider, event_id)`, recording
 * whether a delivery has been handled, so a redelivered event never runs its
 * side effects twice.
 *
 * The ledger stores identifiers only — provider, event id, event type, attempt
 * counts, a SHA-256 of the body and a short error summary. Never the payload,
 * which can carry personal data.
 */

export const WebhookEventStatuses = ["processing", "processed", "failed"] as const;
export type WebhookEventStatus = (typeof WebhookEventStatuses)[number];

/**
 * How long a `processing` claim is honoured before another delivery may take it
 * over. A claim this old belongs to an instance that crashed (or was killed by
 * its platform's timeout) after claiming; it must outlive the longest a handler
 * can legitimately run, which on serverless is the function's maximum duration.
 */
export const DEFAULT_LEASE_SECONDS = 300;

/** `last_error` is a summary for an operator, not a stack trace. */
export const MAX_LEDGER_ERROR_LENGTH = 500;

export interface ClaimInput {
  readonly provider: string;
  readonly eventId: string;
  readonly eventType: string;
  /** Hex SHA-256 of the raw body. */
  readonly payloadHash: string;
}

/**
 * - `Claimed`: this delivery owns the event and must run the handler, then settle
 *   the claim with `markProcessed` or `markFailed` using `token`.
 * - `AlreadyProcessed`: a previous delivery finished it. Acknowledge, do nothing.
 * - `InFlight`: another delivery holds a live claim. Its outcome is unknown, so
 *   the caller should ask the provider to retry later rather than acknowledge.
 */
export type ClaimResult =
  | { readonly _tag: "Claimed"; readonly token: string; readonly attempt: number }
  | { readonly _tag: "AlreadyProcessed" }
  | { readonly _tag: "InFlight" };

/** Identifies a claim when settling it. Only the holder of `token` can settle. */
export interface ClaimHandle {
  readonly provider: string;
  readonly eventId: string;
  readonly token: string;
}

export class WebhookLedgerError extends Data.TaggedError("WebhookLedgerError")<{
  readonly operation: string;
  readonly cause: unknown;
}> {}

/**
 * Contract for a ledger implementation:
 *
 * - `claim` is a single atomic statement. Of any number of concurrent deliveries
 *   of one event, exactly one gets `Claimed`.
 * - A `failed` event, or a `processing` one whose lease has expired, can be
 *   claimed again; each claim increments `attempts`.
 * - A delivery that does not win increments `duplicates`, so redeliveries are
 *   visible in the table.
 * - `markProcessed`/`markFailed` only touch the row while `token` still holds it,
 *   so an instance whose lease was taken over cannot overwrite the new holder.
 */
export interface WebhookLedgerShape {
  readonly claim: (input: ClaimInput) => Effect.Effect<ClaimResult, WebhookLedgerError>;
  readonly markProcessed: (claim: ClaimHandle) => Effect.Effect<void, WebhookLedgerError>;
  readonly markFailed: (
    claim: ClaimHandle,
    error: string,
  ) => Effect.Effect<void, WebhookLedgerError>;
}

export class WebhookLedger extends Context.Tag("@repo/webhooks/WebhookLedger")<
  WebhookLedger,
  WebhookLedgerShape
>() {}

/** Bound an error summary for `last_error`, by code point so it never splits a surrogate pair. */
export const truncateError = (message: string): string =>
  [...message].slice(0, MAX_LEDGER_ERROR_LENGTH).join("");
