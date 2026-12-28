import type { CurrentTenant, DbError, TenantError } from "@repo/db";
import { desc, eq, lt, sql } from "@repo/db/orm";
import type { Effect } from "effect";
import { type Database, scopedQuery, unsafeUnscopedQuery } from "./client";
import { type NewSmsMessageRow, type SmsMessageRow, smsMessages } from "./schema";
import { type NewSmsMessage, smsMessageScope } from "./scopes";

/**
 * The message log.
 *
 * Two writers race for every row: the send path (which learns the message id from
 * the HTTP response) and the webhook path (which can deliver `message.queued`
 * before that response has even been read). They are written as *complementary*
 * upserts on the unique `message_id` — the send path owns the metadata columns and
 * ownership, the webhook path owns status — so they commute and neither clobbers
 * the other.
 */

/**
 * Send-path write, as the sending user. Never touches `status`/`status_rank`, so a
 * delivery webhook that arrived first keeps its progress. That webhook's row has no
 * owner yet, so the upsert claims it — but only an *outbound* one. An unowned
 * inbound row is a message someone sent us; a provider id colliding with it must
 * not hand its body and numbers to the sender. A row that is already someone
 * else's is left alone too, instead of being reassigned.
 */
export const recordSend = (
  rows: ReadonlyArray<NewSmsMessage>,
): Effect.Effect<void, DbError | TenantError, Database | CurrentTenant> =>
  scopedQuery("sms.recordSend", smsMessageScope, async (t) => {
    if (rows.length === 0) return;
    await t.insert(rows).onConflictDoUpdate({
      target: smsMessages.messageId,
      set: {
        toNumber: sql`excluded.to_number`,
        channel: sql`coalesce(excluded.channel, ${smsMessages.channel})`,
        body: sql`coalesce(excluded.body, ${smsMessages.body})`,
        templateId: sql`excluded.template_id`,
        templateName: sql`excluded.template_name`,
        idempotencyKey: sql`excluded.idempotency_key`,
        updatedAt: sql`now()`,
      },
      claimUnowned: { where: eq(smsMessages.direction, "outbound") },
    });
  });

export interface SmsStatusUpdate extends NewSmsMessageRow {
  readonly statusRank: number;
}

/**
 * Webhook-path write. Idempotent (a redelivered event is a no-op) and
 * order-independent: the `setWhere` guard means a `sent` event arriving after
 * `delivered` changes nothing, because its rank is lower.
 *
 * Unscoped by necessity: a provider event identifies a message, not a tenant. It
 * never writes `user_id`, so the webhook path can advance status but can never
 * assign or change ownership.
 */
export const applyStatusEvent = (row: SmsStatusUpdate): Effect.Effect<void, DbError, Database> =>
  unsafeUnscopedQuery(
    "sms.applyStatusEvent",
    "webhook: a provider event names a message id, not a tenant; never writes user_id",
    async ({ db }) => {
      await db
        .insert(smsMessages)
        .values({ ...row, userId: null })
        .onConflictDoUpdate({
          target: smsMessages.messageId,
          set: {
            status: sql`excluded.status`,
            statusRank: sql`excluded.status_rank`,
            channel: sql`coalesce(excluded.channel, ${smsMessages.channel})`,
            fromNumber: sql`coalesce(excluded.from_number, ${smsMessages.fromNumber})`,
            errorCode: sql`coalesce(excluded.error_code, ${smsMessages.errorCode})`,
            errorMessage: sql`coalesce(excluded.error_message, ${smsMessages.errorMessage})`,
            lastEventAt: sql`excluded.last_event_at`,
            updatedAt: sql`now()`,
          },
          setWhere: lt(smsMessages.statusRank, sql`excluded.status_rank`),
        });
    },
  );

/**
 * One of the current tenant's messages. Someone else's message and an inbound row
 * with no matched user both come back `undefined`, the same as an unknown id, so a
 * caller cannot probe for existence.
 */
export const getSmsMessage = (
  messageId: string,
): Effect.Effect<SmsMessageRow | undefined, DbError | TenantError, Database | CurrentTenant> =>
  scopedQuery("sms.get", smsMessageScope, async (t) => {
    const rows = await t.select(eq(smsMessages.messageId, messageId)).limit(1);
    return rows[0];
  });

export const listSmsMessages = (
  limit = 50,
): Effect.Effect<ReadonlyArray<SmsMessageRow>, DbError | TenantError, Database | CurrentTenant> =>
  scopedQuery("sms.list", smsMessageScope, (t) =>
    t.select().orderBy(desc(smsMessages.createdAt)).limit(limit),
  );
