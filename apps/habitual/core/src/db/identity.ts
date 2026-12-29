import { DbError, type Transaction } from "@repo/db";
import type { PgColumn } from "@repo/db/pg";
import { and, eq, gte, isNull, lte, or, sql } from "@repo/db/orm";
import type { ClerkSyncHandler } from "@repo/auth/webhook";
import { Effect } from "effect";
import { type Database, type HabitualSchema, unsafeUnscopedTransaction } from "./client";
import { apiKeys, organizationMembers, organizations, users } from "./schema";

/**
 * Clerk → database sync, driven by the verified Clerk webhook.
 *
 * Every write is version-guarded: a row records the Clerk version (`updated_at`,
 * or the deletion time) of the last event applied, and an event only lands when
 * it is newer. Three rules make the end state independent of delivery order:
 *
 * - Upserts need a strictly newer version; membership deletions an equal or newer
 *   one, so a deletion wins a tie. Deletions are tombstones (`deleted_at`), never
 *   `DELETE`s, so a late `updated` cannot resurrect a row.
 * - A user or organization deletion is final — Clerk never reuses an id — and
 *   repeated deletions keep the greatest version. Upserts never clear it.
 * - A membership is never made active at or before its user's or organization's
 *   deletion, and a deletion tombstones every membership not newer than it. Both
 *   sides take the same per-user and per-organization advisory locks (always user
 *   before organization), so a membership upsert racing a deletion serializes
 *   with it instead of slipping in between its check and its write.
 *
 * Unscoped by necessity: a webhook is a system caller acting on whichever user or
 * organization Clerk names, and a user deletion spans every organization the user
 * belonged to. The Svix signature, not a session, is what authorizes these writes.
 * `organizations.plan` is never written here — billing owns it.
 */

const JUSTIFICATION = "Clerk webhook: signed system sync keyed by Clerk ids, not a tenant request";

type Tx = Transaction<HabitualSchema>;

const newer = (column: PgColumn) => or(isNull(column), sql`${column} < excluded.clerk_updated_at`);

const newerOrEqual = (column: PgColumn) =>
  or(isNull(column), sql`${column} <= excluded.clerk_updated_at`);

/** Postgres's `greatest` ignores nulls, so this is "the later of the two, if any". */
const latest = (column: PgColumn) =>
  sql`greatest(${column}, excluded.${sql.identifier(column.name)})`;

const lockUser = (tx: Tx, userId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`clerk:user:${userId}`}))`);
const lockOrganization = (tx: Tx, organizationId: string) =>
  tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`clerk:org:${organizationId}`}))`);

const sync = (operation: string, write: (tx: Tx) => Promise<unknown>) =>
  unsafeUnscopedTransaction("clerk.sync", JUSTIFICATION, (tx) =>
    Effect.tryPromise({
      try: () => write(tx),
      catch: (cause) => DbError.fromCause(`clerk.${operation}`, cause),
    }).pipe(Effect.asVoid),
  );

export const clerkSyncHandler: ClerkSyncHandler<DbError, Database> = {
  upsertUser: (user, version) =>
    sync("upsertUser", async (tx) => {
      await lockUser(tx, user.id);
      await tx
        .insert(users)
        .values({ clerkId: user.id, displayName: user.displayName, clerkUpdatedAt: version })
        .onConflictDoUpdate({
          target: users.clerkId,
          set: {
            displayName: sql`excluded.display_name`,
            clerkUpdatedAt: sql`excluded.clerk_updated_at`,
            updatedAt: sql`now()`,
          },
          setWhere: and(newer(users.clerkUpdatedAt), isNull(users.deletedAt)),
        });
    }),

  deleteUser: (userId, version) =>
    sync("deleteUser", async (tx) => {
      await lockUser(tx, userId);
      await tx
        .insert(users)
        .values({ clerkId: userId, displayName: null, clerkUpdatedAt: version, deletedAt: version })
        .onConflictDoUpdate({
          target: users.clerkId,
          set: {
            displayName: sql`null`,
            clerkUpdatedAt: latest(users.clerkUpdatedAt),
            deletedAt: latest(users.deletedAt),
            updatedAt: sql`now()`,
          },
        });
      // Their memberships go with them. Habits and messages stay: retention of
      // a deleted user's own data is a product decision, not a sync side effect.
      await tx
        .update(organizationMembers)
        .set({ deletedAt: version, clerkUpdatedAt: version })
        .where(
          and(
            eq(organizationMembers.clerkUserId, userId),
            lte(organizationMembers.clerkUpdatedAt, version),
          ),
        );
    }),

  upsertOrganization: (organization, version) =>
    sync("upsertOrganization", async (tx) => {
      await lockOrganization(tx, organization.id);
      await tx
        .insert(organizations)
        .values({
          clerkOrgId: organization.id,
          name: organization.name,
          slug: organization.slug,
          clerkUpdatedAt: version,
        })
        .onConflictDoUpdate({
          target: organizations.clerkOrgId,
          set: {
            name: sql`excluded.name`,
            slug: sql`excluded.slug`,
            clerkUpdatedAt: sql`excluded.clerk_updated_at`,
            updatedAt: sql`now()`,
          },
          setWhere: and(newer(organizations.clerkUpdatedAt), isNull(organizations.deletedAt)),
        });
    }),

  deleteOrganization: (organizationId, version) =>
    sync("deleteOrganization", async (tx) => {
      await lockOrganization(tx, organizationId);
      await tx
        .insert(organizations)
        .values({
          clerkOrgId: organizationId,
          name: "",
          clerkUpdatedAt: version,
          deletedAt: version,
        })
        .onConflictDoUpdate({
          target: organizations.clerkOrgId,
          set: {
            clerkUpdatedAt: latest(organizations.clerkUpdatedAt),
            deletedAt: latest(organizations.deletedAt),
            updatedAt: sql`now()`,
          },
        });
      await tx
        .update(organizationMembers)
        .set({ deletedAt: version, clerkUpdatedAt: version })
        .where(
          and(
            eq(organizationMembers.tenantId, organizationId),
            lte(organizationMembers.clerkUpdatedAt, version),
          ),
        );
      // A deleted organization's keys stop working at once, and stay dead.
      await tx
        .update(apiKeys)
        .set({ revokedAt: version })
        .where(and(eq(apiKeys.tenantId, organizationId), isNull(apiKeys.revokedAt)));
    }),

  upsertMembership: (membership, version) =>
    sync("upsertMembership", async (tx) => {
      await lockUser(tx, membership.userId);
      await lockOrganization(tx, membership.organizationId);
      const userGone = await tx
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.clerkId, membership.userId), gte(users.deletedAt, version)))
        .limit(1);
      const orgGone = await tx
        .select({ id: organizations.id })
        .from(organizations)
        .where(
          and(
            eq(organizations.clerkOrgId, membership.organizationId),
            gte(organizations.deletedAt, version),
          ),
        )
        .limit(1);
      // The deletion happened at or after this event: applying it would revive a
      // membership that deletion has tombstoned, or would have.
      if (userGone.length > 0 || orgGone.length > 0) return;

      await tx
        .insert(organizationMembers)
        .values({
          tenantId: membership.organizationId,
          clerkUserId: membership.userId,
          clerkMembershipId: membership.id,
          role: membership.role,
          clerkUpdatedAt: version,
        })
        .onConflictDoUpdate({
          target: [organizationMembers.tenantId, organizationMembers.clerkUserId],
          set: {
            clerkMembershipId: sql`excluded.clerk_membership_id`,
            role: sql`excluded.role`,
            clerkUpdatedAt: sql`excluded.clerk_updated_at`,
            deletedAt: sql`null`,
            updatedAt: sql`now()`,
          },
          setWhere: newer(organizationMembers.clerkUpdatedAt),
        });
    }),

  deleteMembership: (membership, version) =>
    sync("deleteMembership", async (tx) => {
      await lockUser(tx, membership.userId);
      await lockOrganization(tx, membership.organizationId);
      await tx
        .insert(organizationMembers)
        .values({
          tenantId: membership.organizationId,
          clerkUserId: membership.userId,
          clerkMembershipId: membership.id,
          role: membership.role,
          clerkUpdatedAt: version,
          deletedAt: version,
        })
        .onConflictDoUpdate({
          target: [organizationMembers.tenantId, organizationMembers.clerkUserId],
          // The deletion carries the membership's final state; writing it makes the
          // tombstone identical whatever order the earlier events arrived in.
          set: {
            clerkMembershipId: sql`excluded.clerk_membership_id`,
            role: sql`excluded.role`,
            clerkUpdatedAt: sql`excluded.clerk_updated_at`,
            deletedAt: sql`excluded.deleted_at`,
            updatedAt: sql`now()`,
          },
          setWhere: newerOrEqual(organizationMembers.clerkUpdatedAt),
        });
    }),
};
