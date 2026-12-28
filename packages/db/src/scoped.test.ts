import { eq, sql } from "drizzle-orm";
import { integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { Cause, Context, Effect, Exit, Option } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { DbError, requireRow } from "./errors";
import type { DatabaseHandle } from "./handle";
import { makeOps } from "./query";
import { tenantColumn, tenantKindColumn, tenantScope } from "./scope";
import { CurrentTenant, provideTenant, type Tenant, TenantError } from "./tenant";
import { makeTestDatabase, type TestDatabase, testDatabaseLayer } from "./testing";

/**
 * The scoped helpers against a real Postgres. Isolation is a property of the SQL
 * they generate, so every assertion here reads back through the database rather
 * than inspecting a builder.
 */

const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: tenantColumn(),
    slug: text("slug").notNull(),
    body: text("body").notNull(),
    version: integer("version").notNull().default(1),
  },
  (t) => [uniqueIndex("notes_slug_key").on(t.slug)],
);

/** Owned by both kinds, so it carries a kind column. */
const ledger = pgTable("ledger", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: tenantColumn(),
  tenantKind: tenantKindColumn(),
  label: text("label").notNull(),
});

/** An existing owner-keyed table whose owner can be unknown, like Habitual's sms_messages. */
const deliveries = pgTable(
  "deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    externalId: text("external_id").notNull(),
    ownerId: text("owner_id"),
    status: text("status").notNull(),
  },
  (t) => [uniqueIndex("deliveries_external_id_key").on(t.externalId)],
);

const schema = { notes, ledger, deliveries };

const DDL = /* SQL */ `
  create table notes (
    id uuid primary key default gen_random_uuid(),
    tenant_id text not null,
    slug text not null,
    body text not null check (length(body) <= 100),
    version integer not null default 1
  );
  create unique index notes_slug_key on notes (slug);
  create table ledger (
    id uuid primary key default gen_random_uuid(),
    tenant_id text not null,
    tenant_kind text not null,
    label text not null
  );
  create table deliveries (
    id uuid primary key default gen_random_uuid(),
    external_id text not null,
    owner_id text,
    status text not null
  );
  create unique index deliveries_external_id_key on deliveries (external_id);
`;

class TestDb extends Context.Tag("@repo/db/test/ScopedDb")<
  TestDb,
  DatabaseHandle<typeof schema>
>() {}

const { scopedQuery, scopedTransaction, unsafeUnscopedQuery } = makeOps(TestDb);

const noteScope = tenantScope(notes, { column: "tenantId", kind: "user" });
const ledgerScope = tenantScope(ledger, {
  column: "tenantId",
  kind: ["user", "org"],
  kindColumn: "tenantKind",
});
const deliveryScope = tenantScope(deliveries, { column: "ownerId", kind: "user" });

const ALICE: Tenant = { tenantId: "user_alice", kind: "user" };
const BOB: Tenant = { tenantId: "user_bob", kind: "user" };

let database: TestDatabase<typeof schema>;

const run = <A, E>(effect: Effect.Effect<A, E, TestDb>) =>
  Effect.runPromiseExit(Effect.provide(effect, testDatabaseLayer(TestDb, database)));

const as = <A, E>(tenant: Tenant, effect: Effect.Effect<A, E, TestDb | CurrentTenant>) =>
  run(provideTenant(effect, tenant));

const succeed = async <A, E>(exit: Promise<Exit.Exit<A, E>>): Promise<A> => {
  const settled = await exit;
  if (Exit.isFailure(settled)) throw new Error(Cause.pretty(settled.cause));
  return settled.value;
};

const failure = async <A, E>(exit: Promise<Exit.Exit<A, E>>): Promise<E> => {
  const settled = await exit;
  if (Exit.isSuccess(settled)) throw new Error("expected a failure");
  const error = Cause.failureOption(settled.cause);
  if (Option.isNone(error)) throw new Error(Cause.pretty(settled.cause));
  return error.value;
};

const allNotes = () => database.orm.select().from(notes).orderBy(notes.slug);

// PGlite boots Postgres compiled to WebAssembly: seconds alone, longer in parallel.
beforeAll(async () => {
  database = await makeTestDatabase(schema, { setupSql: DDL });
}, 60_000);

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await database.pg.exec("truncate notes, ledger, deliveries");
  await database.orm.insert(notes).values([
    { tenantId: ALICE.tenantId, slug: "alice-1", body: "alice's first" },
    { tenantId: ALICE.tenantId, slug: "alice-2", body: "alice's second" },
    { tenantId: BOB.tenantId, slug: "bob-1", body: "bob's first" },
  ]);
});

describe("scoped select", () => {
  it("returns only the current tenant's rows", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.list", noteScope, (t) => t.select().orderBy(notes.slug)),
      ),
    );
    expect(rows.map((row) => row.slug)).toEqual(["alice-1", "alice-2"]);
  });

  it("finds nothing when filtering for another tenant's row", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.get", noteScope, (t) => t.select(eq(notes.slug, "bob-1"))),
      ),
    );
    expect(rows).toEqual([]);
  });

  it("keeps the tenant predicate when the caller's filter is a tautology", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.list", noteScope, (t) => t.select(sql`true or 1 = 1`)),
      ),
    );
    expect(rows.every((row) => row.tenantId === ALICE.tenantId)).toBe(true);
    expect(rows).toHaveLength(2);
  });

  it("filtering on the tenant column cannot widen the scope", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.list", noteScope, (t) => t.select(eq(notes.tenantId, BOB.tenantId))),
      ),
    );
    expect(rows).toEqual([]);
  });

  it("treats ids that differ only by case or padding as different tenants", async () => {
    for (const tenantId of ["USER_ALICE", "User_alice", "user_alice "]) {
      const exit = await as(
        { tenantId, kind: "user" },
        scopedQuery("note.list", noteScope, (t) => t.select()),
      );
      if (Exit.isSuccess(exit)) expect(exit.value).toEqual([]);
      else
        expect(Cause.failureOption(exit.cause)).toMatchObject({ value: { reason: "forbidden" } });
    }
  });

  it("supports ordering and paging without exposing where", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.page", noteScope, (t) =>
          t
            .select()
            .orderBy(sql`${notes.slug} desc`)
            .limit(1)
            .offset(1),
        ),
      ),
    );
    expect(rows.map((row) => row.slug)).toEqual(["alice-1"]);
  });

  it("exposes no method that could replace the predicate, even through a cast", async () => {
    await succeed(
      as(
        ALICE,
        scopedQuery("note.list", noteScope, (t) => {
          const select = t.select() as unknown as Record<string, unknown>;
          for (const method of ["where", "from", "leftJoin", "innerJoin", "$dynamic", "getSQL"]) {
            expect(select[method], method).toBeUndefined();
          }
          return Promise.resolve();
        }),
      ),
    );
  });
});

describe("scoped insert", () => {
  it("stamps the current tenant on rows that omit it", async () => {
    const [row] = await succeed(
      as(
        BOB,
        scopedQuery("note.create", noteScope, (t) =>
          t.insert({ slug: "bob-2", body: "new" }).returning(),
        ),
      ),
    );
    expect(row?.tenantId).toBe(BOB.tenantId);
  });

  it("accepts a row that already names the current tenant", async () => {
    const rows = await succeed(
      as(
        BOB,
        scopedQuery("note.create", noteScope, (t) =>
          t.insert({ tenantId: BOB.tenantId, slug: "bob-2", body: "new" }).returning(),
        ),
      ),
    );
    expect(rows).toHaveLength(1);
  });

  it("refuses a row for another tenant, and writes nothing", async () => {
    const before = await allNotes();
    const error = await failure(
      as(
        BOB,
        scopedQuery("note.create", noteScope, (t) =>
          t.insert([
            { slug: "bob-2", body: "fine" },
            { tenantId: ALICE.tenantId, slug: "planted", body: "for alice" },
          ]),
        ),
      ),
    );
    expect(error).toBeInstanceOf(TenantError);
    expect(error).toMatchObject({ reason: "forbidden" });
    expect(await allNotes()).toEqual(before);
  });

  it("refuses an explicit null or SQL expression for the tenant column", async () => {
    for (const tenantId of [null, sql`'user_alice'`]) {
      const error = await failure(
        as(
          BOB,
          scopedQuery("note.create", noteScope, (t) =>
            // Reachable only by defeating the types, which is exactly what is tested.
            t.insert({ tenantId, slug: "x", body: "x" } as unknown as {
              slug: string;
              body: string;
            }),
          ),
        ),
      );
      expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
    }
  });
});

describe("scoped update and delete", () => {
  it("updates only the current tenant's rows", async () => {
    const updated = await succeed(
      as(
        ALICE,
        scopedQuery("note.touch", noteScope, (t) =>
          t.update({ body: "edited" }, sql`true`).returning(),
        ),
      ),
    );
    expect(updated).toHaveLength(2);
    const bob = await database.orm.select().from(notes).where(eq(notes.slug, "bob-1"));
    expect(bob[0]?.body).toBe("bob's first");
  });

  it("matches nothing when targeting another tenant's row by id", async () => {
    const updated = await succeed(
      as(
        ALICE,
        scopedQuery("note.edit", noteScope, (t) =>
          t.update({ body: "hijacked" }, eq(notes.slug, "bob-1")).returning(),
        ),
      ),
    );
    expect(updated).toEqual([]);
    const bob = await database.orm.select().from(notes).where(eq(notes.slug, "bob-1"));
    expect(bob[0]?.body).toBe("bob's first");
  });

  it("refuses to reassign a row to another tenant", async () => {
    const before = await allNotes();
    const error = await failure(
      as(
        ALICE,
        scopedQuery("note.move", noteScope, (t) =>
          t.update(
            { tenantId: BOB.tenantId, body: "moved" } as unknown as { body: string },
            eq(notes.slug, "alice-1"),
          ),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
    expect(await allNotes()).toEqual(before);
  });

  it("deletes only the current tenant's rows", async () => {
    await succeed(
      as(
        BOB,
        scopedQuery("note.purge", noteScope, (t) => t.delete(sql`true`)),
      ),
    );
    expect((await allNotes()).map((row) => row.slug)).toEqual(["alice-1", "alice-2"]);
  });

  it("cannot delete another tenant's row by id", async () => {
    const deleted = await succeed(
      as(
        BOB,
        scopedQuery("note.delete", noteScope, (t) =>
          t.delete(eq(notes.slug, "alice-1")).returning(),
        ),
      ),
    );
    expect(deleted).toEqual([]);
    expect(await allNotes()).toHaveLength(3);
  });
});

describe("scoped upsert", () => {
  it("updates a conflicting row the tenant owns", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.upsert", noteScope, (t) =>
          t
            .insert({ slug: "alice-1", body: "upserted" })
            .onConflictDoUpdate({ target: notes.slug, set: { body: "upserted" } })
            .returning(),
        ),
      ),
    );
    expect(rows.map((row) => row.body)).toEqual(["upserted"]);
  });

  it("leaves a conflicting row owned by another tenant untouched", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.upsert", noteScope, (t) =>
          t
            .insert({ slug: "bob-1", body: "hijacked" })
            .onConflictDoUpdate({ target: notes.slug, set: { body: "hijacked" } })
            .returning(),
        ),
      ),
    );
    expect(rows).toEqual([]);
    const bob = await database.orm.select().from(notes).where(eq(notes.slug, "bob-1"));
    expect(bob[0]).toMatchObject({ tenantId: BOB.tenantId, body: "bob's first" });
  });

  it("ANDs a caller's setWhere with the ownership guard rather than replacing it", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.upsert", noteScope, (t) =>
          t
            .insert({ slug: "bob-1", body: "hijacked" })
            .onConflictDoUpdate({
              target: notes.slug,
              set: { body: "hijacked" },
              setWhere: sql`true`,
            })
            .returning(),
        ),
      ),
    );
    expect(rows).toEqual([]);
  });

  it("refuses a conflict update that would move the row", async () => {
    const error = await failure(
      as(
        ALICE,
        scopedQuery("note.upsert", noteScope, (t) =>
          t.insert({ slug: "alice-1", body: "x" }).onConflictDoUpdate({
            target: notes.slug,
            set: { tenantId: BOB.tenantId } as unknown as { body: string },
          }),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
  });

  it("does nothing on conflict with another tenant's row", async () => {
    const rows = await succeed(
      as(
        ALICE,
        scopedQuery("note.ensure", noteScope, (t) =>
          t
            .insert({ slug: "bob-1", body: "x" })
            .onConflictDoNothing({ target: notes.slug })
            .returning(),
        ),
      ),
    );
    expect(rows).toEqual([]);
  });

  describe("claimUnowned", () => {
    beforeEach(async () => {
      await database.orm.insert(deliveries).values([
        { externalId: "ext_unowned", ownerId: null, status: "delivered" },
        { externalId: "ext_bob", ownerId: BOB.tenantId, status: "delivered" },
      ]);
    });

    const claim = (externalId: string) =>
      scopedQuery("delivery.record", deliveryScope, (t) =>
        t
          .insert({ externalId, status: "queued" })
          .onConflictDoUpdate({ target: deliveries.externalId, set: {}, claimUnowned: true })
          .returning(),
      );

    it("takes over a row a system path wrote before its owner was known", async () => {
      const rows = await succeed(as(ALICE, claim("ext_unowned")));
      // The webhook's progress survives; only ownership is written.
      expect(rows).toEqual([
        expect.objectContaining({ ownerId: ALICE.tenantId, status: "delivered" }),
      ]);
    });

    it("never takes over a row another tenant owns", async () => {
      const rows = await succeed(as(ALICE, claim("ext_bob")));
      expect(rows).toEqual([]);
      const [row] = await database.orm
        .select()
        .from(deliveries)
        .where(eq(deliveries.externalId, "ext_bob"));
      expect(row?.ownerId).toBe(BOB.tenantId);
    });

    it("does not claim unowned rows without opting in", async () => {
      const rows = await succeed(
        as(
          ALICE,
          scopedQuery("delivery.record", deliveryScope, (t) =>
            t
              .insert({ externalId: "ext_unowned", status: "queued" })
              .onConflictDoUpdate({ target: deliveries.externalId, set: { status: "queued" } })
              .returning(),
          ),
        ),
      );
      expect(rows).toEqual([]);
    });

    it("never selects unowned rows", async () => {
      const rows = await succeed(
        as(
          ALICE,
          scopedQuery("delivery.list", deliveryScope, (t) => t.select()),
        ),
      );
      expect(rows).toEqual([]);
    });
  });
});

describe("tenant kinds", () => {
  it("keeps a user and an org with the same id apart on a shared table", async () => {
    const asUser: Tenant = { tenantId: "same_id", kind: "user" };
    const asOrg: Tenant = { tenantId: "same_id", kind: "org" };
    await succeed(
      as(
        asUser,
        scopedQuery("ledger.add", ledgerScope, (t) => t.insert({ label: "user row" })),
      ),
    );
    await succeed(
      as(
        asOrg,
        scopedQuery("ledger.add", ledgerScope, (t) => t.insert({ label: "org row" })),
      ),
    );

    const userRows = await succeed(
      as(
        asUser,
        scopedQuery("ledger.list", ledgerScope, (t) => t.select()),
      ),
    );
    const orgRows = await succeed(
      as(
        asOrg,
        scopedQuery("ledger.list", ledgerScope, (t) => t.select()),
      ),
    );
    expect(userRows.map((row) => row.label)).toEqual(["user row"]);
    expect(orgRows.map((row) => row.label)).toEqual(["org row"]);
    expect(orgRows[0]?.tenantKind).toBe("org");
  });

  it("refuses an org tenant on a user-owned table before querying", async () => {
    const error = await failure(
      as(
        { tenantId: ALICE.tenantId, kind: "org" },
        scopedQuery("note.list", noteScope, (t) => t.select()),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
  });

  it("refuses to stamp a different kind on a shared table", async () => {
    const error = await failure(
      as(
        { tenantId: "same_id", kind: "user" },
        scopedQuery("ledger.add", ledgerScope, (t) => t.insert({ label: "x", tenantKind: "org" })),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
  });
});

describe("failing closed", () => {
  /** A handle that fails the test if anything reaches the database. */
  const untouchable = new Proxy({} as DatabaseHandle<typeof schema>, {
    get: (_target, key) => {
      throw new Error(`database reached through "${String(key)}"`);
    },
  });

  const runWithout = <A, E>(effect: Effect.Effect<A, E, TestDb | CurrentTenant>) =>
    Effect.runPromiseExit(
      // Deliberately unsound: the types already demand a tenant, and this checks the
      // runtime still refuses when a context is assembled without one.
      Effect.provideService(effect as Effect.Effect<A, E, TestDb>, TestDb, untouchable),
    );

  it("fails with unauthenticated, before touching the database, when there is no tenant", async () => {
    const error = await failure(runWithout(scopedQuery("note.list", noteScope, (t) => t.select())));
    expect(error).toMatchObject({ _tag: "TenantError", reason: "unauthenticated" });
  });

  it("fails a scoped transaction the same way", async () => {
    const error = await failure(runWithout(scopedTransaction("note.tx", () => Effect.void)));
    expect(error).toMatchObject({ _tag: "TenantError", reason: "unauthenticated" });
  });

  it.each([
    ["empty", ""],
    ["whitespace", "   "],
    ["leading space", " user_alice"],
    ["trailing newline", "user_alice\n"],
    ["NUL", "user_\u0000alice"],
    ["oversized", "u".repeat(256)],
  ])("refuses a %s tenant id", async (_label, tenantId) => {
    const exit = await Effect.runPromiseExit(
      Effect.provideService(
        Effect.provideService(
          scopedQuery("note.list", noteScope, (t) => t.select()),
          CurrentTenant,
          { tenantId, kind: "user" },
        ),
        TestDb,
        untouchable,
      ),
    );
    expect(Cause.failureOption(Exit.isFailure(exit) ? exit.cause : Cause.empty)).toMatchObject({
      value: { _tag: "TenantError", reason: "forbidden" },
    });
  });

  it("refuses an unknown tenant kind", async () => {
    const error = await failure(
      as(
        { tenantId: ALICE.tenantId, kind: "admin" } as unknown as Tenant,
        scopedQuery("note.list", noteScope, (t) => t.select()),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
  });

  it("never echoes the tenant id in a denial's message", async () => {
    const error = await failure(
      as(
        { tenantId: "user_secret_id", kind: "org" },
        scopedQuery("note.list", noteScope, (t) => t.select()),
      ),
    );
    expect(error.message).toBe("Forbidden");
  });
});

describe("scopedTransaction", () => {
  it("commits every statement as the tenant it opened with", async () => {
    await succeed(
      as(
        ALICE,
        scopedTransaction("note.bulk", (tx) =>
          Effect.gen(function* () {
            yield* tx.query(noteScope, (t) => t.insert({ slug: "alice-3", body: "three" }));
            yield* tx.query(noteScope, (t) => t.update({ version: 2 }, eq(notes.slug, "alice-3")));
            expect(tx.tenant).toEqual(ALICE);
          }),
        ),
      ),
    );
    const [row] = await database.orm.select().from(notes).where(eq(notes.slug, "alice-3"));
    expect(row).toMatchObject({ tenantId: ALICE.tenantId, version: 2 });
  });

  it("keeps the opening tenant even if the body provides another", async () => {
    await succeed(
      as(
        ALICE,
        scopedTransaction("note.switch", (tx) =>
          provideTenant(
            tx.query(noteScope, (t) => t.insert({ slug: "alice-3", body: "three" })),
            BOB,
          ),
        ),
      ),
    );
    const [row] = await database.orm.select().from(notes).where(eq(notes.slug, "alice-3"));
    expect(row?.tenantId).toBe(ALICE.tenantId);
  });

  it("rolls back when a statement is refused", async () => {
    const before = await allNotes();
    const error = await failure(
      as(
        ALICE,
        scopedTransaction("note.bulk", (tx) =>
          Effect.gen(function* () {
            yield* tx.query(noteScope, (t) => t.insert({ slug: "alice-3", body: "three" }));
            yield* tx.query(noteScope, (t) =>
              t.insert({ tenantId: BOB.tenantId, slug: "x", body: "x" }),
            );
          }),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
    expect(await allNotes()).toEqual(before);
  });

  it("refuses a table of another kind and rolls back", async () => {
    const before = await allNotes();
    const error = await failure(
      as(
        { tenantId: "org_acme", kind: "org" },
        scopedTransaction("mixed", (tx) =>
          Effect.gen(function* () {
            yield* tx.query(ledgerScope, (t) => t.insert({ label: "org row" }));
            yield* tx.query(noteScope, (t) => t.select());
          }),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "TenantError", reason: "forbidden" });
    expect(await allNotes()).toEqual(before);
    expect(await database.orm.select().from(ledger)).toEqual([]);
  });

  it("re-raises the body's own typed failure after rolling back", async () => {
    class Abort extends Error {
      readonly _tag = "Abort";
    }
    const error = await failure(
      as(
        ALICE,
        scopedTransaction("note.abort", (tx) =>
          tx
            .query(noteScope, (t) => t.insert({ slug: "alice-3", body: "three" }))
            .pipe(Effect.zipRight(Effect.fail(new Abort()))),
        ),
      ),
    );
    expect(error).toBeInstanceOf(Abort);
    expect(await allNotes()).toHaveLength(3);
  });
});

describe("DbError classification", () => {
  it("reports a unique violation as conflict, with a message that names nothing", async () => {
    const error = await failure(
      as(
        ALICE,
        scopedQuery("note.create", noteScope, (t) => t.insert({ slug: "alice-1", body: "dup" })),
      ),
    );
    expect(error).toBeInstanceOf(DbError);
    expect(error).toMatchObject({ reason: "conflict", operation: "note.create" });
    expect(error.message).not.toMatch(/notes|slug|insert|alice/i);
  });

  it("reports a check violation as invalid_request", async () => {
    const error = await failure(
      as(
        ALICE,
        scopedQuery("note.create", noteScope, (t) =>
          t.insert({ slug: "long", body: "x".repeat(101) }),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "DbError", reason: "invalid_request" });
  });

  it("reports a not-null violation as invalid_request", async () => {
    const error = await failure(
      as(
        ALICE,
        scopedQuery("note.create", noteScope, (t) =>
          t.insert({ slug: "nobody", body: null } as unknown as { slug: string; body: string }),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "DbError", reason: "invalid_request" });
  });

  it("leaves an unclassified failure without a reason", async () => {
    const error = await failure(
      run(
        unsafeUnscopedQuery("broken", "test: provokes a syntax error", ({ db }) =>
          db.execute(sql`selec 1`),
        ),
      ),
    );
    expect(error).toMatchObject({ _tag: "DbError" });
    expect(error.reason).toBeUndefined();
  });

  it("turns an empty required lookup into not_found, for missing and foreign rows alike", async () => {
    const lookup = (slug: string) =>
      scopedQuery("note.get", noteScope, (t) => t.select(eq(notes.slug, slug)).limit(1)).pipe(
        Effect.flatMap(requireRow("note.get")),
      );
    const missing = await failure(as(ALICE, lookup("nope")));
    const foreign = await failure(as(ALICE, lookup("bob-1")));
    expect(missing).toMatchObject({ _tag: "DbError", reason: "not_found" });
    expect(foreign).toEqual(missing);
  });
});

describe("unsafeUnscopedQuery", () => {
  it("sees every tenant's rows", async () => {
    const rows = await succeed(
      run(
        unsafeUnscopedQuery("note.audit", "test: cross-tenant read", ({ read }) =>
          read.select().from(notes),
        ),
      ),
    );
    expect(rows).toHaveLength(3);
  });

  it("dies on a blank justification instead of running", async () => {
    const exit = await run(unsafeUnscopedQuery("note.audit", "  ", ({ db }) => db.delete(notes)));
    expect(Exit.isFailure(exit) && Cause.isDie(exit.cause)).toBe(true);
    expect(await allNotes()).toHaveLength(3);
  });
});

describe("tenantScope", () => {
  it("rejects a column the table does not have", () => {
    // @ts-expect-error — not a column of `notes`.
    expect(() => tenantScope(notes, { column: "ownerId", kind: "user" })).toThrow(/no column/);
  });

  it("requires a kind column for a table owned by more than one kind", () => {
    expect(() => tenantScope(notes, { column: "tenantId", kind: ["user", "org"] })).toThrow(
      /kindColumn/,
    );
  });

  it("rejects an empty kind list", () => {
    expect(() => tenantScope(notes, { column: "tenantId", kind: [] })).toThrow(/kind/);
  });

  it("checks the column types at compile time", () => {
    // Compile-time assertions; each line must fail to typecheck. Wrapped in a
    // function that never runs, because the runtime checks above would throw.
    const _typeAssertions = () => {
      // @ts-expect-error — `version` is an integer, it cannot hold a tenant id.
      tenantScope(notes, { column: "version", kind: "user" });
      // @ts-expect-error — `label` is free text, not restricted to tenant kinds.
      tenantScope(ledger, { column: "tenantId", kind: ["user", "org"], kindColumn: "label" });
      void scopedQuery("note.edit", noteScope, (t) =>
        // @ts-expect-error — reassigning a row's tenant is not expressible.
        t.update({ tenantId: BOB.tenantId }, sql`true`),
      );
      void scopedQuery("note.list", noteScope, (t) =>
        // @ts-expect-error — the tenant predicate cannot be replaced.
        t.select().where(sql`true`),
      );
      const withoutTenant = Effect.provide(
        scopedQuery("note.list", noteScope, (t) => t.select()),
        testDatabaseLayer(TestDb, database),
      );
      // @ts-expect-error — a scoped query cannot run without a tenant.
      void Effect.runPromise(withoutTenant);
    };
    expect(_typeAssertions).toBeTypeOf("function");
  });
});
