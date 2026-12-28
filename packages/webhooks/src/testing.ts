import { randomUUID } from "node:crypto";
import { Effect, Layer } from "effect";
import {
  type ClaimHandle,
  DEFAULT_LEASE_SECONDS,
  truncateError,
  WebhookLedger,
  type WebhookEventStatus,
  type WebhookLedgerShape,
} from "./ledger";

/**
 * Test-only: an in-memory ledger with the same contract as the Postgres one,
 * for exercising `defineWebhook` without a database. Not for production — it is
 * per process, so two instances would each claim the same event.
 */

export interface MemoryLedgerRow {
  readonly provider: string;
  readonly eventId: string;
  eventType: string;
  status: WebhookEventStatus;
  attempts: number;
  duplicates: number;
  lastError: string | null;
  payloadHash: string;
  claimToken: string | null;
  claimedAt: number;
  processedAt: number | null;
}

export interface MemoryLedger extends WebhookLedgerShape {
  readonly rows: ReadonlyMap<string, MemoryLedgerRow>;
  readonly row: (provider: string, eventId: string) => MemoryLedgerRow | undefined;
  readonly layer: Layer.Layer<WebhookLedger>;
}

const keyOf = (provider: string, eventId: string) => `${provider}\u0000${eventId}`;

export const makeMemoryLedger = (
  options: { readonly leaseSeconds?: number; readonly now?: () => number } = {},
): MemoryLedger => {
  const rows = new Map<string, MemoryLedgerRow>();
  const now = options.now ?? Date.now;
  const leaseMs = (options.leaseSeconds ?? DEFAULT_LEASE_SECONDS) * 1000;

  const settle = (claim: ClaimHandle, apply: (row: MemoryLedgerRow) => void) =>
    Effect.sync(() => {
      const row = rows.get(keyOf(claim.provider, claim.eventId));
      if (row !== undefined && row.claimToken === claim.token) apply(row);
    });

  const ledger: WebhookLedgerShape = {
    claim: (input) =>
      Effect.sync(() => {
        const key = keyOf(input.provider, input.eventId);
        const token = randomUUID();
        const existing = rows.get(key);
        if (existing === undefined) {
          rows.set(key, {
            provider: input.provider,
            eventId: input.eventId,
            eventType: input.eventType,
            status: "processing",
            attempts: 1,
            duplicates: 0,
            lastError: null,
            payloadHash: input.payloadHash,
            claimToken: token,
            claimedAt: now(),
            processedAt: null,
          });
          return { _tag: "Claimed", token, attempt: 1 } as const;
        }
        const reclaimable =
          existing.status === "failed" ||
          (existing.status === "processing" && existing.claimedAt < now() - leaseMs);
        if (!reclaimable) {
          existing.duplicates += 1;
          return existing.status === "processed"
            ? ({ _tag: "AlreadyProcessed" } as const)
            : ({ _tag: "InFlight" } as const);
        }
        existing.status = "processing";
        existing.attempts += 1;
        existing.claimToken = token;
        existing.claimedAt = now();
        existing.eventType = input.eventType;
        existing.payloadHash = input.payloadHash;
        return { _tag: "Claimed", token, attempt: existing.attempts } as const;
      }),
    markProcessed: (claim) =>
      settle(claim, (row) => {
        row.status = "processed";
        row.processedAt = now();
        row.claimToken = null;
        row.lastError = null;
      }),
    markFailed: (claim, error) =>
      settle(claim, (row) => {
        row.status = "failed";
        row.claimToken = null;
        row.lastError = truncateError(error);
      }),
  };

  return {
    ...ledger,
    rows,
    row: (provider, eventId) => rows.get(keyOf(provider, eventId)),
    layer: Layer.succeed(WebhookLedger, ledger),
  };
};
