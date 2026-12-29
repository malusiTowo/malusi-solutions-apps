import type { TestDatabase } from "@repo/db/testing";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { contactRateLimits, type MsoSiteSchema } from "../db";
import { makeMsoSiteTestDatabase } from "../db/test-database";
import type { ContactMode } from "../deployment";
import { brokenDatabase, makeHarness, post, testConfig } from "./testing";

let database: TestDatabase<MsoSiteSchema>;
beforeAll(async () => {
  database = await makeMsoSiteTestDatabase();
});
afterAll(() => database.close());
beforeEach(() => database.orm.delete(contactRateLimits));
afterEach(() => vi.restoreAllMocks());

const config = { turnstile: { secret: "secret", siteKey: "key" } };
const broken = { kind: "challenge_unavailable", reason: "widget" };

it("raises one alert however many browsers report, on however many instances", async () => {
  const instances = [makeHarness(database, { config }), makeHarness(database, { config })];
  const statuses = await Promise.all(
    Array.from({ length: 40 }, async (_, index) => {
      const headers = { "x-forwarded-for": `203.0.113.${index}` };
      const response = await instances[index % 2]?.reportWidgetFailure(post("", headers));
      return response?.status;
    }),
  );
  expect(new Set(statuses)).toEqual(new Set([204]));
  expect(instances.flatMap((instance) => instance.alerts)).toEqual([broken]);
  expect(instances.map((instance) => instance.runtimesBuilt())).toEqual([1, 1]);
});

it("speaks up again when the widget is still broken an hour later", async () => {
  const site = makeHarness(database, { config });
  await site.reportWidgetFailure(post(""));
  await database.orm.delete(contactRateLimits);
  await site.reportWidgetFailure(post(""));
  expect(site.alerts).toEqual([broken]);

  const later = Date.now() + 3_600_000;
  vi.spyOn(Date, "now").mockReturnValue(later);
  await site.reportWidgetFailure(post(""));
  expect(site.alerts).toEqual([broken, broken]);
});

it("still gets through, once, while the database is down", async () => {
  const site = makeHarness(brokenDatabase(database), { config });
  for (let sent = 0; sent < 5; sent += 1) await site.reportWidgetFailure(post(""));
  expect(site.alerts.map((alert) => alert.kind)).toEqual([
    "rate_limiter_unavailable",
    "challenge_unavailable",
  ]);
});

it("ignores a report from another site", async () => {
  const site = makeHarness(database, { config });
  const response = await site.reportWidgetFailure(post("", { origin: "https://evil.example" }));
  expect(response.status).toBe(403);
  expect(site.alerts).toEqual([]);
});

it.each<[string, ContactMode]>([
  ["a demo", { kind: "preview" }],
  ["a closed form", { kind: "disabled" }],
  ["a misconfigured form", { kind: "misconfigured", problems: ["DATABASE_URL"] }],
  ["a form without Turnstile", { kind: "live", config: testConfig }],
])("does nothing for %s", async (_, mode) => {
  const site = makeHarness(database, { mode });
  expect((await site.reportWidgetFailure(post(""))).status).toBe(204);
  expect([site.alerts, site.runtimesBuilt()]).toEqual([[], 0]);
});
