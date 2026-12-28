import type { ClerkSyncEvent } from "@repo/auth/webhook";
import type { TestDatabase } from "@repo/db/testing";
import * as fc from "fast-check";
import { Effect } from "effect";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { syncClerkEvent } from "../identity";
import type { HabitualSchema } from "./client";
import { organizationMembers, organizations } from "./schema";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "./test-database";

// Each case boots nothing new but replays a sequence twice; keep the default low.
fc.configureGlobal({ numRuns: Math.min(Number(process.env.FUZZ_RUNS ?? 100), 200) });

let database: TestDatabase<HabitualSchema>;
beforeAll(async () => {
  database = await makeHabitualTestDatabase();
});
afterAll(async () => {
  await database.close();
});

const membership = { id: "orgmem_1", organizationId: "org_acme", userId: "user_zoe" };

/** Distinct versions: Clerk never stamps two different states of one row identically. */
const events = fc
  .uniqueArray(fc.integer({ min: 1, max: 10_000 }), { minLength: 1, maxLength: 8 })
  .chain((versions) =>
    fc.tuple(
      ...versions.map((version) =>
        fc.oneof(
          fc.constantFrom("org:member", "org:admin").map((role): ClerkSyncEvent => ({
            _tag: "MembershipUpserted",
            membership: { ...membership, role },
            version: new Date(version),
          })),
          fc.constant<ClerkSyncEvent>({
            _tag: "MembershipDeleted",
            membership: { ...membership, role: "org:member" },
            version: new Date(version),
          }),
          fc.string({ minLength: 1, maxLength: 20 }).map((name): ClerkSyncEvent => ({
            _tag: "OrganizationUpserted",
            organization: { id: "org_acme", name, slug: null },
            version: new Date(version),
          })),
        ),
      ),
    ),
  );

const replay = async (sequence: ReadonlyArray<ClerkSyncEvent>) => {
  await database.pg.exec("truncate organizations, organization_members");
  await Effect.runPromise(
    Effect.forEach(sequence, syncClerkEvent, { discard: true }).pipe(
      Effect.provide(habitualTestDatabaseLayer(database)),
    ),
  );
  const [member] = await database.orm.select().from(organizationMembers);
  const [org] = await database.orm.select().from(organizations);
  return {
    member: member && { role: member.role, deleted: member.deletedAt !== null },
    org: org?.name,
  };
};

describe("Clerk sync is order-independent", () => {
  it("any delivery order, with duplicates, converges to the in-order state", async () => {
    await fc.assert(
      fc.asyncProperty(
        events,
        fc.array(fc.nat(), { minLength: 10, maxLength: 10 }),
        async (sequence, keys) => {
          const inOrder = [...sequence].sort((a, b) => a.version.getTime() - b.version.getTime());
          const shuffled = [...sequence, ...sequence.slice(0, 2)]
            .map((event, index) => ({ event, key: keys[index] ?? 0 }))
            .sort((a, b) => a.key - b.key)
            .map(({ event }) => event);
          expect(await replay(shuffled)).toEqual(await replay(inOrder));
        },
      ),
    );
  }, 300_000);
});
