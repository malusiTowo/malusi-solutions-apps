import type { ClerkSyncEvent } from "@repo/auth/webhook";
import type { TestDatabase } from "@repo/db/testing";
import * as fc from "fast-check";
import { Effect } from "effect";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { syncClerkEvent } from "../identity";
import type { HabitualSchema } from "./client";
import { organizationMembers, organizations, users } from "./schema";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "./test-database";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

let database: TestDatabase<HabitualSchema>;
beforeAll(async () => {
  database = await makeHabitualTestDatabase();
});
afterAll(async () => {
  await database.close();
});

const USER = "user_zoe";
const ORG = "org_acme";
const membership = (role: string) => ({ id: "orgmem_1", organizationId: ORG, userId: USER, role });

/** Every kind of event that touches the one user, organization and membership. */
const eventAt = (version: number): fc.Arbitrary<ClerkSyncEvent> => {
  const at = new Date(version);
  return fc.oneof(
    fc.string({ minLength: 1, maxLength: 12 }).map((name): ClerkSyncEvent => ({
      _tag: "UserUpserted",
      user: { id: USER, displayName: name },
      version: at,
    })),
    fc.constant<ClerkSyncEvent>({ _tag: "UserDeleted", userId: USER, version: at }),
    fc.string({ minLength: 1, maxLength: 12 }).map((name): ClerkSyncEvent => ({
      _tag: "OrganizationUpserted",
      organization: { id: ORG, name, slug: null },
      version: at,
    })),
    fc.constant<ClerkSyncEvent>({ _tag: "OrganizationDeleted", organizationId: ORG, version: at }),
    fc.constantFrom("org:member", "org:admin").map((role): ClerkSyncEvent => ({
      _tag: "MembershipUpserted",
      membership: membership(role),
      version: at,
    })),
    fc.constantFrom("org:member", "org:admin").map((role): ClerkSyncEvent => ({
      _tag: "MembershipDeleted",
      membership: membership(role),
      version: at,
    })),
  );
};

/** Distinct versions: Clerk never stamps two different states of one entity identically. */
const sequences = fc
  .uniqueArray(fc.integer({ min: 1, max: 10_000 }), { minLength: 1, maxLength: 10 })
  .chain((versions) => fc.tuple(...versions.map(eventAt)));

/**
 * What a reader can observe. A tombstone's leftover columns are not observable —
 * a deleted user, organization or membership is simply gone — so only liveness
 * and the live values are compared.
 */
const observe = async () => {
  const [user] = await database.orm.select().from(users);
  const [org] = await database.orm.select().from(organizations);
  const [member] = await database.orm.select().from(organizationMembers);
  return {
    user: user === undefined ? "absent" : user.deletedAt !== null ? "deleted" : user.displayName,
    org: org === undefined ? "absent" : org.deletedAt !== null ? "deleted" : org.name,
    member: member === undefined || member.deletedAt !== null ? "inactive" : member.role,
  };
};

const replay = async (sequence: ReadonlyArray<ClerkSyncEvent>) => {
  await database.pg.exec("truncate users, organizations, organization_members");
  await Effect.runPromise(
    Effect.forEach(sequence, syncClerkEvent, { discard: true }).pipe(
      Effect.provide(habitualTestDatabaseLayer(database)),
    ),
  );
  return observe();
};

const latestOf = (sequence: ReadonlyArray<ClerkSyncEvent>, tag: ClerkSyncEvent["_tag"]): number =>
  Math.max(-1, ...sequence.filter((e) => e._tag === tag).map((e) => e.version.getTime()));

describe("Clerk sync is order-independent", () => {
  it("any interleaving of user, organization and membership events, with duplicates, converges to the in-order state", async () => {
    await fc.assert(
      fc.asyncProperty(
        sequences,
        fc.array(fc.nat(), { minLength: 13, maxLength: 13 }),
        fc.array(fc.nat({ max: 9 }), { maxLength: 3 }),
        async (sequence, keys, duplicates) => {
          const inOrder = [...sequence].sort((a, b) => a.version.getTime() - b.version.getTime());
          const redelivered = duplicates
            .map((index) => sequence[index % sequence.length])
            .filter((event): event is ClerkSyncEvent => event !== undefined);
          const shuffled = [...sequence, ...redelivered]
            .map((event, index) => ({ event, key: keys[index] ?? 0 }))
            .sort((a, b) => a.key - b.key)
            .map(({ event }) => event);
          expect(await replay(shuffled)).toEqual(await replay(inOrder));
        },
      ),
    );
  }, 1_800_000);

  it("never leaves an active membership when its user or organization was deleted after the last upsert", async () => {
    await fc.assert(
      fc.asyncProperty(sequences, async (sequence) => {
        const state = await replay(sequence);
        const lastUpsert = latestOf(sequence, "MembershipUpserted");
        if (
          latestOf(sequence, "UserDeleted") >= lastUpsert ||
          latestOf(sequence, "OrganizationDeleted") >= lastUpsert
        ) {
          expect(state.member).toBe("inactive");
        }
      }),
    );
  }, 1_800_000);
});
