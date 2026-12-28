import { DbError } from "@repo/db";
import type { PgColumn } from "@repo/db/pg";
import { and, eq, isNull, lte, or, sql } from "@repo/db/orm";
import type { ClerkSyncHandler } from "@repo/auth/webhook";
import { Effect } from "effect";
import { type Database, unsafeUnscopedQuery, unsafeUnscopedTransaction } from "./client";
import { apiKeys, organizationMembers, organizations, users } from "./schema";

/**
 * Clerk → database sync, driven by the verified Clerk webhook.
 *
 * Every write is version-guarded: a row records the Clerk version (`updated_at`,
 * or the deletion time) of the last event applied, and an event only lands when
 * it is newer. Upserts need a strictly newer version, deletions an equal or newer
 * one, so a deletion wins a tie. Deletions are tombstones (`deleted_at`) rather
 * than `DELETE`s, which is what stops a late `updated` from resurrecting a row.
 *
 * Unscoped by necessity: a webhook is a system caller acting on whichever user or
 * organization Clerk names, and a user deletion spans every organization the user
 * belonged to. The Svix signature, not a session, is what authorizes these writes.
 * `organizations.plan` is never written here — billing owns it.
 */

const JUSTIFICATION = "Clerk webhook: signed system sync keyed by Clerk ids, not a tenant request";

const newer = (column: PgColumn) => or(isNull(column), sql`${column} < excluded.clerk_updated_at`);
const newerOrEqual = (column: PgColumn) =>
  or(isNull(column), sql`${column} <= excluded.clerk_updated_at`);

export const clerkSyncHandler: ClerkSyncHandler<DbError, Database> = {
  upsertUser: (user, version) =>
    unsafeUnscopedQuery("clerk.upsertUser", JUSTIFICATION, async ({ db }) => {
      await db
        .insert(users)
        .values({ clerkId: user.id, displayName: user.displayName, clerkUpdatedAt: version })
        .onConflictDoUpdate({
          target: users.clerkId,
          set: {
            displayName: sql`excluded.display_name`,
            clerkUpdatedAt: sql`excluded.clerk_updated_at`,
            deletedAt: sql`null`,
            updatedAt: sql`now()`,
          },
          setWhere: newer(users.clerkUpdatedAt),
        });
    }),

  deleteUser: (userId, version) =>
    unsafeUnscopedTransaction("clerk.deleteUser", JUSTIFICATION, (tx) =>
      Effect.tryPromise({
        try: async () => {
          await tx
            .insert(users)
            .values({
              clerkId: userId,
              displayName: null,
              clerkUpdatedAt: version,
              deletedAt: version,
            })
            .onConflictDoUpdate({
              target: users.clerkId,
              set: {
                displayName: sql`null`,
                clerkUpdatedAt: sql`excluded.clerk_updated_at`,
                deletedAt: sql`excluded.deleted_at`,
                updatedAt: sql`now()`,
              },
              setWhere: newerOrEqual(users.clerkUpdatedAt),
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
        },
        catch: (cause) => DbError.fromCause("clerk.deleteUser", cause),
      }),
    ),

  upsertOrganization: (organization, version) =>
    unsafeUnscopedQuery("clerk.upsertOrganization", JUSTIFICATION, async ({ db }) => {
      await db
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
            deletedAt: sql`null`,
            updatedAt: sql`now()`,
          },
          setWhere: newer(organizations.clerkUpdatedAt),
        });
    }),

  deleteOrganization: (organizationId, version) =>
    unsafeUnscopedTransaction("clerk.deleteOrganization", JUSTIFICATION, (tx) =>
      Effect.tryPromise({
        try: async () => {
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
                clerkUpdatedAt: sql`excluded.clerk_updated_at`,
                deletedAt: sql`excluded.deleted_at`,
                updatedAt: sql`now()`,
              },
              setWhere: newerOrEqual(organizations.clerkUpdatedAt),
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
          // A deleted organization's keys stop working at once, and stay dead even
          // if the organization were ever recreated under the same id.
          await tx
            .update(apiKeys)
            .set({ revokedAt: version })
            .where(and(eq(apiKeys.tenantId, organizationId), isNull(apiKeys.revokedAt)));
        },
        catch: (cause) => DbError.fromCause("clerk.deleteOrganization", cause),
      }),
    ),

  upsertMembership: (membership, version) =>
    unsafeUnscopedQuery("clerk.upsertMembership", JUSTIFICATION, async ({ db }) => {
      await db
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
    unsafeUnscopedQuery("clerk.deleteMembership", JUSTIFICATION, async ({ db }) => {
      await db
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
