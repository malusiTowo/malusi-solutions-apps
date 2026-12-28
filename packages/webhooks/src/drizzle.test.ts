import type { DatabaseHandle } from "@repo/db";
import { pgTable, uniqueIndex } from "@repo/db/pg";
import { makeTestDatabase, type TestDatabase } from "@repo/db/testing";
import { Context, Effect } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { makeWebhookLedger, webhookEventColumns } from "./drizzle";
import type { ClaimInput, WebhookLedgerShape } from "./ledger";

const webhookEvents = pgTable("webhook_events", webhookEventColumns(), (t) => [
  uniqueIndex("webhook_events_provider_event_id_key").on(t.provider, t.eventId),
]);
const schema = { webhookEvents };

class TestDb extends Context.Tag("test/WebhooksDb")<TestDb, DatabaseHandle<typeof schema>>() {}

// Mirrors what drizzle-kit generates for a product declaring the table above.
const DDL = `
create table webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  event_id text not null,
  event_type text not null,
  status text not null,
  attempts integer not null default 1,
  duplicates integer not null default 0,
  last_error text,
  payload_hash text not null,
  claim_token uuid,
  received_at timestamptz not null default now(),
  claimed_at timestamptz not null default now(),
  processed_at timestamptz
);
create unique index webhook_events_provider_event_id_key on webhook_events (provider, event_id);
`;

let database: TestDatabase<typeof schema>;
let ledger: WebhookLedgerShape;

// PGlite boots Postgres compiled to WebAssembly: seconds alone, longer in parallel.
beforeAll(async () => {
  database = await makeTestDatabase(schema, { setupSql: DDL });
  ledger = makeWebhookLedger(TestDb, database.handle, webhookEvents, { leaseSeconds: 60 });
}, 60_000);
afterAll(async () => {
  await database.close();
});
beforeEach(async () => {
  await database.pg.exec("truncate webhook_events");
});

const input = (eventId = "evt_1", provider = "stripe"): ClaimInput => ({
  provider,
  eventId,
  eventType: "customer.subscription.updated",
  payloadHash: "a".repeat(64),
});

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const rows = () => database.orm.select().from(webhookEvents);

describe("Postgres webhook ledger", () => {
  it("claims a new event, then reports it in flight, then processed", async () => {
    const claim = await run(ledger.claim(input()));
    expect(claim).toMatchObject({ _tag: "Claimed", attempt: 1 });
    expect(await run(ledger.claim(input()))).toEqual({ _tag: "InFlight" });
    if (claim._tag !== "Claimed") throw new Error("unreachable");
    await run(ledger.markProcessed({ provider: "stripe", eventId: "evt_1", token: claim.token }));
    expect(await run(ledger.claim(input()))).toEqual({ _tag: "AlreadyProcessed" });

    const [row] = await rows();
    expect(row).toMatchObject({
      status: "processed",
      attempts: 1,
      duplicates: 2,
      claimToken: null,
      lastError: null,
    });
    expect(row?.processedAt).toBeInstanceOf(Date);
  });

  it("lets exactly one of many concurrent claims win", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => run(ledger.claim(input()))));
    expect(results.filter((result) => result._tag === "Claimed")).toHaveLength(1);
    expect(results.filter((result) => result._tag === "InFlight")).toHaveLength(9);
    expect(await rows()).toHaveLength(1);
  });

  it("re-claims a failed event and counts the attempt", async () => {
    const first = await run(ledger.claim(input()));
    if (first._tag !== "Claimed") throw new Error("unreachable");
    await run(
      ledger.markFailed({ provider: "stripe", eventId: "evt_1", token: first.token }, "boom"),
    );
    expect((await rows())[0]).toMatchObject({ status: "failed", lastError: "boom" });

    const retry = await run(ledger.claim(input()));
    expect(retry).toMatchObject({ _tag: "Claimed", attempt: 2 });
  });

  it("takes over an abandoned claim only once its lease has expired", async () => {
    const first = await run(ledger.claim(input()));
    if (first._tag !== "Claimed") throw new Error("unreachable");
    expect(await run(ledger.claim(input()))).toEqual({ _tag: "InFlight" });

    await database.pg.exec("update webhook_events set claimed_at = now() - interval '61 seconds'");
    const takeover = await run(ledger.claim(input()));
    expect(takeover).toMatchObject({ _tag: "Claimed", attempt: 2 });

    // The crashed instance comes back and tries to settle: its token no longer holds.
    await run(ledger.markProcessed({ provider: "stripe", eventId: "evt_1", token: first.token }));
    expect((await rows())[0]?.status).toBe("processing");
    if (takeover._tag !== "Claimed") throw new Error("unreachable");
    await run(
      ledger.markProcessed({ provider: "stripe", eventId: "evt_1", token: takeover.token }),
    );
    expect((await rows())[0]?.status).toBe("processed");
  });

  it("scopes ids by provider and bounds stored errors", async () => {
    await run(ledger.claim(input("evt_1", "stripe")));
    expect(await run(ledger.claim(input("evt_1", "sent")))).toMatchObject({ _tag: "Claimed" });

    const claim = await run(ledger.claim(input("evt_2")));
    if (claim._tag !== "Claimed") throw new Error("unreachable");
    await run(
      ledger.markFailed(
        { provider: "stripe", eventId: "evt_2", token: claim.token },
        "é".repeat(900),
      ),
    );
    const stored = (await rows()).find((row) => row.eventId === "evt_2");
    expect([...(stored?.lastError ?? "")]).toHaveLength(500);
  });

  it("fails with WebhookLedgerError when the database is unreachable", async () => {
    const broken = await makeTestDatabase(schema, { setupSql: DDL });
    await broken.close();
    const offline = makeWebhookLedger(TestDb, broken.handle, webhookEvents);
    const exit = await Effect.runPromiseExit(offline.claim(input()));
    expect(exit._tag).toBe("Failure");
    if (exit._tag === "Failure") {
      expect(JSON.stringify(exit.cause)).toContain("WebhookLedgerError");
    }
  }, 60_000);
});
