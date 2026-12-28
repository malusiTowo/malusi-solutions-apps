import type { ClerkSyncEvent } from "@repo/auth/webhook";
import type { TestDatabase } from "@repo/db/testing";
import { Effect } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { syncClerkEvent } from "../identity";
import type { HabitualSchema } from "./client";
import { apiKeys, organizationMembers, organizations, users } from "./schema";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "./test-database";

let database: TestDatabase<HabitualSchema>;

beforeAll(async () => {
  database = await makeHabitualTestDatabase();
});
afterAll(async () => {
  await database.close();
});
beforeEach(async () => {
  await database.pg.exec("truncate users, organizations, organization_members, api_keys");
});

const apply = (...events: ReadonlyArray<ClerkSyncEvent>) =>
  Effect.runPromise(
    Effect.forEach(events, syncClerkEvent, { discard: true }).pipe(
      Effect.provide(habitualTestDatabaseLayer(database)),
    ),
  );

const at = (ms: number) => new Date(ms);

const org = (version: number, name = "Acme"): ClerkSyncEvent => ({
  _tag: "OrganizationUpserted",
  organization: { id: "org_acme", name, slug: "acme" },
  version: at(version),
});
const orgDeleted = (version: number): ClerkSyncEvent => ({
  _tag: "OrganizationDeleted",
  organizationId: "org_acme",
  version: at(version),
});
const membership = {
  id: "orgmem_1",
  organizationId: "org_acme",
  userId: "user_zoe",
  role: "org:member",
};
const joined = (version: number, role = "org:member"): ClerkSyncEvent => ({
  _tag: "MembershipUpserted",
  membership: { ...membership, role },
  version: at(version),
});
const left = (version: number): ClerkSyncEvent => ({
  _tag: "MembershipDeleted",
  membership,
  version: at(version),
});

const members = () => database.orm.select().from(organizationMembers);
const orgs = () => database.orm.select().from(organizations);

describe("Clerk sync", () => {
  it("mirrors users with minimal profile data, idempotently", async () => {
    const created: ClerkSyncEvent = {
      _tag: "UserUpserted",
      user: { id: "user_zoe", displayName: "Zoë" },
      version: at(10),
    };
    await apply(created, created, created);
    const rows = await database.orm.select().from(users);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ clerkId: "user_zoe", displayName: "Zoë", deletedAt: null });
  });

  it("ignores an older update arriving after a newer one", async () => {
    await apply(org(20, "Acme Ltd"), org(10, "Acme (old)"));
    expect((await orgs())[0]?.name).toBe("Acme Ltd");
  });

  it("accepts a membership before its organization exists", async () => {
    await apply(joined(5));
    expect(await members()).toHaveLength(1);
    await apply(org(1));
    expect(await orgs()).toHaveLength(1);
    expect((await members())[0]).toMatchObject({ tenantId: "org_acme", role: "org:member" });
  });

  it("never lets a stale update resurrect a removed membership", async () => {
    await apply(joined(10), left(30), joined(20, "org:admin"));
    expect((await members())[0]).toMatchObject({ role: "org:member" });
    expect((await members())[0]?.deletedAt).not.toBeNull();
  });

  it("records a removal that arrives before the membership itself", async () => {
    await apply(left(30), joined(10));
    expect((await members())[0]?.deletedAt).not.toBeNull();
  });

  it("restores a membership re-created after removal (invite, remove, re-invite)", async () => {
    await apply(joined(10), left(20), joined(30, "org:admin"));
    expect((await members())[0]).toMatchObject({ role: "org:admin", deletedAt: null });
  });

  // fast-check counterexample: the tombstone's role used to depend on delivery order.
  it("a removal's tombstone is the same whatever came before it", async () => {
    await apply(left(2), joined(5, "org:admin"), left(8));
    const inOrder = (await members())[0];
    await database.pg.exec("truncate organization_members");
    await apply(left(8), left(2), joined(5, "org:admin"));
    const shuffled = (await members())[0];
    expect({ role: shuffled?.role, deleted: shuffled?.deletedAt !== null }).toEqual({
      role: inOrder?.role,
      deleted: true,
    });
  });

  // QA finding: a membership event older than its user's or org's deletion revived it.
  it("never creates an active membership for a user deleted at or after the event", async () => {
    await apply({ _tag: "UserDeleted", userId: "user_zoe", version: at(10) }, joined(5));
    expect((await members()).filter((row) => row.deletedAt === null)).toEqual([]);
    await apply(joined(10));
    expect((await members()).filter((row) => row.deletedAt === null)).toEqual([]);
  });

  it("never creates an active membership in an organization deleted at or after the event", async () => {
    await apply(orgDeleted(10), joined(5));
    expect((await members()).filter((row) => row.deletedAt === null)).toEqual([]);
  });

  it("treats Clerk deletions as final: a newer upsert does not revive a deleted org or user", async () => {
    await apply(orgDeleted(10), org(20, "Revived?"));
    expect((await orgs())[0]?.deletedAt).not.toBeNull();
    await apply(
      { _tag: "UserDeleted", userId: "user_zoe", version: at(10) },
      { _tag: "UserUpserted", user: { id: "user_zoe", displayName: "Back" }, version: at(20) },
    );
    expect((await database.orm.select().from(users))[0]?.deletedAt).not.toBeNull();
  });

  it("role changes apply in version order", async () => {
    await apply(joined(10), joined(30, "org:admin"), joined(20, "org:member"));
    expect((await members())[0]?.role).toBe("org:admin");
  });

  it("deleting an organization tombstones it and its memberships and revokes its keys", async () => {
    await apply(org(1), joined(2));
    await database.orm.insert(apiKeys).values({
      tenantId: "org_acme",
      name: "ERP",
      keyHash: "a".repeat(64),
      prefix: "mso_live_",
      lastFour: "abcd",
      scopes: ["org:read"],
      createdBy: "user_zoe",
    });
    await apply(orgDeleted(50), org(40, "Late update"));
    expect((await orgs())[0]).toMatchObject({ name: "Acme" });
    expect((await orgs())[0]?.deletedAt).not.toBeNull();
    expect((await members())[0]?.deletedAt).not.toBeNull();
    expect((await database.orm.select().from(apiKeys))[0]?.revokedAt).not.toBeNull();
  });

  it("deleting a user tombstones them and every membership they had", async () => {
    await apply(
      { _tag: "UserUpserted", user: { id: "user_zoe", displayName: "Zoë" }, version: at(1) },
      joined(2),
      { _tag: "UserDeleted", userId: "user_zoe", version: at(100) },
      { _tag: "UserUpserted", user: { id: "user_zoe", displayName: "Stale" }, version: at(50) },
    );
    const [user] = await database.orm.select().from(users);
    expect(user).toMatchObject({ displayName: null });
    expect(user?.deletedAt).not.toBeNull();
    expect((await members())[0]?.deletedAt).not.toBeNull();
  });

  it("never writes the organization's plan", async () => {
    await apply(org(1));
    await database.pg.exec("update organizations set plan = 'pro'");
    await apply(org(2, "Renamed"));
    expect((await orgs())[0]).toMatchObject({ name: "Renamed", plan: "pro" });
  });

  it("stores unicode names verbatim", async () => {
    await apply(org(1, "Ŝkola ☕ 株式会社 — اختبار"));
    expect((await orgs())[0]?.name).toBe("Ŝkola ☕ 株式会社 — اختبار");
  });
});
