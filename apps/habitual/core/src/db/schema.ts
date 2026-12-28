import {
  index,
  integer,
  pgEnum,
  pgTable,
  tenantColumn,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "@repo/db/pg";
import { SmsStatuses } from "@repo/sms";
import { HabitColors } from "../models/habit";

/**
 * Habitual's Postgres schema.
 *
 * Server-only: it pulls in `drizzle-orm/pg-core`, so nothing here may ever be
 * re-exported from `@habitual/core/models` — that subpath is bundled by Metro.
 * The dependency runs one way, `db/schema.ts -> models/habit.ts`, never back.
 */

/** Reuses the tuple the mobile app already imports, so the two can never drift. */
export const habitColor = pgEnum("habit_color", HabitColors);

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Raw Clerk user id (`user_2abc…`). Clerk owns identity; this is the join key. */
    clerkId: text("clerk_id").notNull(),
    displayName: text("display_name"),
    level: integer("level").notNull().default(1),
    xp: integer("xp").notNull().default(0),
    coins: integer("coins").notNull().default(0),
    /**
     * Clerk's `updated_at` (or deletion time) of the last event applied. Sync only
     * applies a newer event, so redelivered and reordered webhooks converge. Null
     * for rows the seed or the app wrote before sync existed.
     */
    clerkUpdatedAt: timestamp("clerk_updated_at", { withTimezone: true, mode: "date" }),
    /** Tombstone: the user was deleted in Clerk. Kept so a late update cannot resurrect it. */
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("users_clerk_id_key").on(t.clerkId)],
);

/**
 * Clerk organizations, mirrored by the Clerk webhook. `clerk_org_id` is the org
 * tenant id — the value `CurrentTenant` carries for `kind: "org"`.
 */
export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkOrgId: text("clerk_org_id").notNull(),
    name: text("name").notNull(),
    slug: text("slug"),
    /**
     * Derived server-side by billing from synced subscriptions. Clerk sync never
     * writes it and no client input reaches it.
     */
    plan: text("plan").notNull().default("free"),
    clerkUpdatedAt: timestamp("clerk_updated_at", { withTimezone: true, mode: "date" }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [uniqueIndex("organizations_clerk_org_id_key").on(t.clerkOrgId)],
);

/**
 * Memberships, mirrored by the Clerk webhook and owned by their organization
 * (`tenant_id` is the Clerk org id). No foreign key to `organizations`: a
 * membership event may arrive before its organization's.
 */
export const organizationMembers = pgTable(
  "organization_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: tenantColumn(),
    clerkUserId: text("clerk_user_id").notNull(),
    clerkMembershipId: text("clerk_membership_id").notNull(),
    /** Raw Clerk role key, e.g. `org:admin`. */
    role: text("role").notNull(),
    clerkUpdatedAt: timestamp("clerk_updated_at", { withTimezone: true, mode: "date" }).notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("organization_members_tenant_user_key").on(t.tenantId, t.clerkUserId),
    index("organization_members_clerk_user_id_idx").on(t.clerkUserId),
  ],
);

/**
 * Organization API keys. Only a hash of the key is stored, never the key: the
 * prefix and last four characters are enough to recognise one in a list.
 */
export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The owning organization's Clerk id. Every key belongs to exactly one. */
    tenantId: tenantColumn(),
    name: text("name").notNull(),
    /** SHA-256, or HMAC-SHA256 under `API_KEY_PEPPER`, of the full key. */
    keyHash: text("key_hash").notNull(),
    prefix: text("prefix").notNull(),
    lastFour: text("last_four").notNull(),
    scopes: text("scopes").array().notNull().default([]),
    /** Clerk user id of the member who created it. */
    createdBy: text("created_by").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
    lastUsedAt: timestamp("last_used_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("api_keys_key_hash_key").on(t.keyHash),
    index("api_keys_tenant_created_at_idx").on(t.tenantId, t.createdAt.desc()),
  ],
);

export const habits = pgTable(
  "habits",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Deliberately no foreign key: a habit may be created before the `users` row
    // exists, and Clerk — not this database — is the source of truth for identity.
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    color: habitColor("color").notNull(),
    /** Days of week this habit repeats: 0 = Sunday … 6 = Saturday. */
    repeatDays: integer("repeat_days").array().notNull().default([]),
    /** Free-form local time as the client already sends it, e.g. "7:00 AM". */
    reminderAt: text("reminder_at"),
    dailyGoal: text("daily_goal"),
    streak: integer("streak").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("habits_user_id_idx").on(t.userId),
    index("habits_user_id_created_at_idx").on(t.userId, t.createdAt.desc()),
  ],
);

/** Mirrors `@repo/sms`'s status vocabulary, so the two can never disagree. */
export const smsStatus = pgEnum("sms_status", SmsStatuses);

/** Named tuple so the GraphQL enum reads the members rather than restating them. */
export const SmsDirections = ["outbound", "inbound"] as const;
export const smsDirection = pgEnum("sms_direction", SmsDirections);

export const smsMessages = pgTable(
  "sms_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /**
     * The provider's per-recipient message id. Unique, and the anchor that makes
     * the send path and the webhook path converge on one row whichever arrives
     * first.
     */
    messageId: text("message_id").notNull(),
    direction: smsDirection("direction").notNull().default("outbound"),
    /** Raw Clerk id of the sender. Null for inbound messages with no matched user. */
    userId: text("user_id"),
    toNumber: text("to_number").notNull(),
    fromNumber: text("from_number"),
    channel: text("channel"),
    status: smsStatus("status").notNull().default("queued"),
    /**
     * Monotonic guard, from `SmsStatusRank`. Delivery webhooks are not ordered,
     * so status is only advanced when the incoming rank is strictly higher.
     */
    statusRank: integer("status_rank").notNull().default(0),
    templateId: text("template_id"),
    templateName: text("template_name"),
    body: text("body"),
    errorCode: text("error_code"),
    errorMessage: text("error_message"),
    idempotencyKey: text("idempotency_key"),
    lastEventAt: timestamp("last_event_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    uniqueIndex("sms_messages_message_id_key").on(t.messageId),
    index("sms_messages_user_id_created_at_idx").on(t.userId, t.createdAt.desc()),
    index("sms_messages_idempotency_key_idx").on(t.idempotencyKey),
  ],
);

export type OrganizationRow = typeof organizations.$inferSelect;
export type OrganizationMemberRow = typeof organizationMembers.$inferSelect;
export type ApiKeyRow = typeof apiKeys.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type HabitRow = typeof habits.$inferSelect;
export type NewHabitRow = typeof habits.$inferInsert;
export type SmsMessageRow = typeof smsMessages.$inferSelect;
export type NewSmsMessageRow = typeof smsMessages.$inferInsert;
