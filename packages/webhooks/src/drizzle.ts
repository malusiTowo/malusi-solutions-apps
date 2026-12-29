import { randomUUID } from "node:crypto";
import { type DatabaseHandle, makeOps } from "@repo/db";
import { and, type BuildColumns, eq, sql } from "@repo/db/orm";
import { integer, type PgTableWithColumns, text, timestamp, uuid } from "@repo/db/pg";
import { type Context, Effect, Layer } from "effect";
import {
  type ClaimResult,
  DEFAULT_LEASE_SECONDS,
  truncateError,
  WebhookEventStatuses,
  WebhookLedger,
  WebhookLedgerError,
  type WebhookLedgerShape,
} from "./ledger";

/**
 * The Postgres ledger. Like `@repo/db`, this package owns no table: a product
 * declares its own `webhook_events` with these columns and the unique index the
 * claim relies on, and passes it in —
 *
 *   export const webhookEvents = pgTable("webhook_events", webhookEventColumns(), (t) => [
 *     uniqueIndex("webhook_events_provider_event_id_key").on(t.provider, t.eventId),
 *   ]);
 *
 * The table is a system table shared by every tenant (an event names a provider
 * object, not a tenant), so every statement goes through the audited unscoped
 * escape hatch.
 */

const tz = { withTimezone: true, mode: "date" } as const;

export const webhookEventColumns = () => ({
  id: uuid("id").primaryKey().defaultRandom(),
  provider: text("provider").notNull(),
  eventId: text("event_id").notNull(),
  eventType: text("event_type").notNull(),
  status: text("status", { enum: WebhookEventStatuses }).notNull(),
  /** Claims taken, including the first. */
  attempts: integer("attempts").notNull().default(1),
  /** Deliveries that found the event already processed or in flight. */
  duplicates: integer("duplicates").notNull().default(0),
  lastError: text("last_error"),
  /** Hex SHA-256 of the body as last claimed. The body itself is never stored. */
  payloadHash: text("payload_hash").notNull(),
  /** Held by the delivery that owns a `processing` row; null once settled. */
  claimToken: uuid("claim_token"),
  receivedAt: timestamp("received_at", tz).notNull().defaultNow(),
  claimedAt: timestamp("claimed_at", tz).notNull().defaultNow(),
  processedAt: timestamp("processed_at", tz),
});

export type WebhookEventColumns = ReturnType<typeof webhookEventColumns>;

/** Any table declared with `webhookEventColumns()`, whatever the product names it. */
export type WebhookEventsTable = PgTableWithColumns<{
  name: string;
  schema: undefined;
  columns: BuildColumns<string, WebhookEventColumns, "pg">;
  dialect: "pg";
}>;

export interface WebhookLedgerOptions {
  readonly leaseSeconds?: number;
}

const JUSTIFICATION =
  "webhook ledger: provider events are keyed by provider ids and claimed before any tenant is known";

/**
 * A ledger over `table`, running on `handle`.
 *
 * Claiming is one `INSERT … ON CONFLICT DO UPDATE`. Postgres locks the
 * conflicting row and re-evaluates the update against its latest version, so of
 * any number of concurrent deliveries exactly one writes its own claim token;
 * the rest see someone else's and back off. Every assignment in the `SET` reads
 * the row as it was before the statement, so `reclaimable` is evaluated once.
 * Time comes from the database clock, so instances with skewed clocks agree on
 * when a lease has expired.
 */
export const makeWebhookLedger = <Self, TSchema extends Record<string, unknown>>(
  tag: Context.Tag<Self, DatabaseHandle<TSchema>>,
  handle: DatabaseHandle<TSchema>,
  table: WebhookEventsTable,
  options: WebhookLedgerOptions = {},
): WebhookLedgerShape => {
  const { unsafeUnscopedQuery } = makeOps(tag);
  const leaseSeconds = Math.max(1, Math.floor(options.leaseSeconds ?? DEFAULT_LEASE_SECONDS));

  const run = <A>(operation: string, f: (db: DatabaseHandle<TSchema>["db"]) => PromiseLike<A>) =>
    unsafeUnscopedQuery(operation, JUSTIFICATION, ({ db }) => f(db)).pipe(
      Effect.provideService(tag, handle),
      Effect.mapError((cause) => new WebhookLedgerError({ operation, cause })),
    );

  const owned = (claim: { provider: string; eventId: string; token: string }) =>
    and(
      eq(table.provider, claim.provider),
      eq(table.eventId, claim.eventId),
      eq(table.claimToken, claim.token),
    );

  const reclaimable = sql`(${table.status} = 'failed' or (${table.status} = 'processing' and ${table.claimedAt} < now() - make_interval(secs => ${leaseSeconds}::int)))`;
  const when = (then: unknown, otherwise: unknown) =>
    sql`case when ${reclaimable} then ${then} else ${otherwise} end`;

  return {
    claim: (input) => {
      const token = randomUUID();
      return run("webhooks.claim", (db) =>
        db
          .insert(table)
          .values({
            provider: input.provider,
            eventId: input.eventId,
            eventType: input.eventType,
            status: "processing",
            attempts: 1,
            duplicates: 0,
            payloadHash: input.payloadHash,
            claimToken: token,
            receivedAt: sql`now()`,
            claimedAt: sql`now()`,
          })
          .onConflictDoUpdate({
            target: [table.provider, table.eventId],
            set: {
              status: when(sql`'processing'`, table.status),
              attempts: when(sql`${table.attempts} + 1`, table.attempts),
              duplicates: when(table.duplicates, sql`${table.duplicates} + 1`),
              claimToken: when(sql`excluded.claim_token`, table.claimToken),
              claimedAt: when(sql`now()`, table.claimedAt),
              eventType: when(sql`excluded.event_type`, table.eventType),
              payloadHash: when(sql`excluded.payload_hash`, table.payloadHash),
            },
          })
          .returning({
            status: table.status,
            attempts: table.attempts,
            claimToken: table.claimToken,
          }),
      ).pipe(
        Effect.flatMap((rows): Effect.Effect<ClaimResult, WebhookLedgerError> => {
          const row = rows[0];
          if (row === undefined) {
            return Effect.fail(
              new WebhookLedgerError({
                operation: "webhooks.claim",
                cause: "claim returned no row",
              }),
            );
          }
          if (row.claimToken === token) {
            return Effect.succeed({ _tag: "Claimed", token, attempt: row.attempts });
          }
          return Effect.succeed(
            row.status === "processed" ? { _tag: "AlreadyProcessed" } : { _tag: "InFlight" },
          );
        }),
      );
    },

    markProcessed: (claim) =>
      run("webhooks.markProcessed", (db) =>
        db
          .update(table)
          .set({
            status: "processed",
            processedAt: sql`now()`,
            claimToken: null,
            lastError: null,
          })
          .where(owned(claim)),
      ).pipe(Effect.asVoid),

    markFailed: (claim, error) =>
      run("webhooks.markFailed", (db) =>
        db
          .update(table)
          .set({ status: "failed", claimToken: null, lastError: truncateError(error) })
          .where(owned(claim)),
      ).pipe(Effect.asVoid),
  };
};

/** `WebhookLedger` over a product's `Database` tag and `webhook_events` table. */
export const layerWebhookLedger = <Self, TSchema extends Record<string, unknown>>(
  tag: Context.Tag<Self, DatabaseHandle<TSchema>>,
  table: WebhookEventsTable,
  options: WebhookLedgerOptions = {},
): Layer.Layer<WebhookLedger, never, Self> =>
  Layer.effect(
    WebhookLedger,
    Effect.map(tag, (handle) => makeWebhookLedger(tag, handle, table, options)),
  );
