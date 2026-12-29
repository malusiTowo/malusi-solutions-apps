import { sql } from "@repo/db/orm";
import { type TestDatabase, testDatabaseLayer } from "@repo/db/testing";
import { Effect, Layer } from "effect";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contactLeads, contactRateLimits, Database, type MsoSiteSchema } from "../db";
import { makeMsoSiteTestDatabase } from "../db/test-database";
import { type ContactAlert, ContactAlerts } from "./alerts";
import { LeadStoreLive } from "./leads";
import { handleMaintenanceRequest, maintainLeads } from "./maintenance";
import { rateLimiterLayer } from "./rate-limit";
import { testConfig } from "./testing";

let database: TestDatabase<MsoSiteSchema>;
beforeAll(async () => {
  database = await makeMsoSiteTestDatabase();
});
afterAll(() => database.close());

const addLead = (name: string, age: string, status: "received" | "notified") =>
  database.orm.insert(contactLeads).values({
    submissionId: crypto.randomUUID(),
    name,
    email: "a@example.com",
    message: "m",
    consentAt: new Date(),
    policyVersion: "v",
    status,
    createdAt: sql`now() - ${age}::interval`,
  });

describe("the daily job", () => {
  it("deletes what is past its time, keeps the rest, and flags leads nobody was told about", async () => {
    await addLead("expired", "13 months", "notified");
    await addLead("kept", "11 months", "notified");
    await addLead("stuck", "2 hours", "received");
    await addLead("in progress", "1 minute", "received");
    await database.orm.insert(contactRateLimits).values([
      { key: "old", windowEndsAt: sql`now() - interval '1 minute'` },
      { key: "open", windowEndsAt: sql`now() + interval '1 minute'` },
    ]);
    const alerts: ContactAlert[] = [];

    const result = await maintainLeads.pipe(
      Effect.provide(
        Layer.merge(LeadStoreLive, rateLimiterLayer(testConfig.hashSecret)).pipe(
          Layer.provide(testDatabaseLayer(Database, database)),
          Layer.provideMerge(Layer.succeed(ContactAlerts, (alert) => void alerts.push(alert))),
        ),
      ),
      Effect.runPromise,
    );

    expect(result).toEqual({ deleted: 1 });
    const leads = await database.orm.select({ name: contactLeads.name }).from(contactLeads);
    expect(leads.map((lead) => lead.name)).toEqual(["kept", "stuck", "in progress"]);
    const limits = await database.orm
      .select({ key: contactRateLimits.key })
      .from(contactRateLimits);
    expect(limits).toEqual([{ key: "open" }]);
    expect(alerts).toEqual([{ kind: "lead_stuck", reason: "count_1" }]);
  });
});

describe("the cron endpoint", () => {
  const env = { CRON_SECRET: "cron-secret-1234", DATABASE_URL: "postgresql://a:b@db.invalid/x" };
  const call = (authorization: string | undefined, extra: Record<string, string> = {}) => {
    const alerts: ContactAlert[] = [];
    const headers = new Headers(
      authorization === undefined ? [] : [["authorization", authorization]],
    );
    return handleMaintenanceRequest(
      new Request("https://malusi.example/api/cron/leads", { headers }),
      { ...env, ...extra },
      (alert) => void alerts.push(alert),
    ).then((response) => ({ status: response.status, alerts }));
  };

  it.each([undefined, "", "Bearer ", "Bearer wrong", "cron-secret-1234", "Bearer undefined"])(
    "is hidden from a caller presenting %j",
    async (authorization) => {
      expect(await call(authorization)).toEqual({ status: 404, alerts: [] });
    },
  );

  it("is hidden when no secret is configured", async () => {
    expect(await call("Bearer ", { CRON_SECRET: "" })).toEqual({ status: 404, alerts: [] });
  });

  it("does nothing on a preview", async () => {
    const preview = { SITE_PREVIEW_MODE: "1", VERCEL_ENV: "preview" };
    expect(await call("Bearer cron-secret-1234", preview)).toEqual({ status: 404, alerts: [] });
  });

  it("reports a failure instead of passing over it", async () => {
    expect(await call("Bearer cron-secret-1234")).toMatchObject({
      status: 500,
      alerts: [{ kind: "retention_failed" }],
    });
  }, 15_000);
});
