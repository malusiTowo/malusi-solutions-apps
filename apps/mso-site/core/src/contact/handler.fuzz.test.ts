import { createHmac } from "node:crypto";
import { eq } from "@repo/db/orm";
import type { TestDatabase } from "@repo/db/testing";
import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contactRateLimits, type MsoSiteSchema } from "../db";
import { makeMsoSiteTestDatabase } from "../db/test-database";
import { Locales } from "../content/locales";
import { CONFIRMATION_SITE_LIMIT } from "./rate-limit";
import { decodeReply } from "./reply";
import { makeHarness, post, testConfig, validRequest } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

let database: TestDatabase<MsoSiteSchema>;
beforeAll(async () => {
  database = await makeMsoSiteTestDatabase();
});
afterAll(() => database.close());

const REPLIES = [200, 400, 403, 413, 415, 422, 429];

describe("handleContactRequest", () => {
  it("answers any body with a known reply, and never reports one as a fault", async () => {
    const site = makeHarness(database);
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string({ unit: "binary" }), fc.json()), async (body) => {
        const reply = await site.submit(post(body));
        expect(REPLIES).toContain(reply.status);
        expect(decodeReply(reply.body)).toMatchObject({ _tag: "Right" });
      }),
    );
    expect(site.alerts).toEqual([]);
  });

  it("stores any accepted text and gives it back unchanged", async () => {
    const site = makeHarness(database);
    let sender = 0;
    const text = fc.string({ unit: "grapheme", minLength: 1, maxLength: 100 });
    await fc.assert(
      fc.asyncProperty(text, text, async (name, message) => {
        sender += 1;
        const request = validRequest({ name, message });
        const reply = await site.submit(
          post(request, { "x-forwarded-for": `2001:db8:${sender.toString(16)}::1` }),
        );
        expect([200, 422]).toContain(reply.status);
        if (reply.status !== 200) return;
        const { rows } = await database.pg.query<{ name: string; message: string }>(
          "select name, message from contact_leads where submission_id = $1",
          [request.submissionId],
        );
        expect(rows).toEqual([{ name: name.trim(), message: message.trim() }]);
      }),
    );
    expect(site.alerts.filter((alert) => alert.kind !== "email_held")).toEqual([]);
  }, 60_000);

  it("stores any accepted locale code unchanged", async () => {
    const site = makeHarness(database);
    let sender = 0;
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...Locales), async (locale) => {
        sender += 1;
        const request = validRequest({ locale });
        const reply = await site.submit(
          post(request, { "x-forwarded-for": `2001:db8:aa${sender.toString(16)}::1` }),
        );
        expect(reply.status).toBe(200);
        const { rows } = await database.pg.query<{ locale: string }>(
          "select locale from contact_leads where submission_id = $1",
          [request.submissionId],
        );
        expect(rows).toEqual([{ locale }]);
      }),
    );
  }, 60_000);

  it("never puts visitor text into confirmation-failure alerts", async () => {
    const site = makeHarness(database, {
      config: { sendConfirmation: true },
      send: async (message) =>
        message.to === "leads@malusi.example"
          ? { id: "1", error: null, statusCode: null }
          : { id: null, error: "provider quoted thandi@example.com", statusCode: 422 },
    });
    const name = "FuzzNombre";
    const message = "Contenido fuzz secreto";
    await site.submit(post(validRequest({ name, message, locale: "es" })));
    for (const alert of site.alerts) {
      const text = JSON.stringify(alert);
      expect(text).not.toContain(name);
      expect(text).not.toContain(message);
      expect(text).not.toContain("thandi@example.com");
      expect(text).not.toContain("provider quoted");
    }
  });

  it("accepts only its own origin", async () => {
    const site = makeHarness(database, { mode: { kind: "preview" } });
    await fc.assert(
      fc.asyncProperty(fc.webUrl(), async (url) => {
        const { origin, host } = new URL(url);
        const reply = await site.submit(post(validRequest(), { origin }));
        expect(reply.status).toBe(host === "malusi.example" ? 200 : 403);
      }),
    );
  });
});

it("still accepts the enquiry when the site confirmation cap is hit", async () => {
  const site = makeHarness(database, { config: { sendConfirmation: true } });
  for (let index = 0; index < CONFIRMATION_SITE_LIMIT.max; index += 1) {
    const reply = await site.submit(
      post(validRequest({ email: `fuzz-cap-${index}@example.com` }), {
        "x-forwarded-for": `10.20.${Math.floor(index / 256)}.${index % 256}`,
      }),
    );
    expect(reply.status).toBe(200);
  }
  const reply = await site.submit(
    post(validRequest({ email: "fuzz-cap-overflow@example.com" }), {
      "x-forwarded-for": "10.20.99.99",
    }),
  );
  expect(reply.status).toBe(200);
  const failures = site.alerts.filter((alert) => alert.kind === "confirmation_failed");
  expect(failures.some((alert) => alert.reason === "site_limit")).toBe(true);
  expect(JSON.stringify(failures)).not.toContain("fuzz-cap-overflow@example.com");

  const siteKey = `confirmation_site:${createHmac("sha256", testConfig.hashSecret)
    .update("everyone")
    .digest("hex")}`;
  await database.orm.delete(contactRateLimits).where(eq(contactRateLimits.key, siteKey));
  const retry = await site.submit(
    post(validRequest({ email: "fuzz-cap-overflow@example.com" }), {
      "x-forwarded-for": "10.20.99.98",
    }),
  );
  expect(retry.status).toBe(200);
  expect(
    site.attempts.some(
      (message) =>
        message.to === "fuzz-cap-overflow@example.com" &&
        message.idempotencyKey?.startsWith("confirmation-"),
    ),
  ).toBe(true);
}, 120_000);

it("a widget report can't put anything in an alert, or raise a second one", async () => {
  const turnstile = { secret: "secret", siteKey: "key" };
  const site = makeHarness(database, { config: { turnstile } });
  const headerValue = fc.stringMatching(/^[\x21-\x7e]{1,40}$/);
  await fc.assert(
    fc.asyncProperty(
      fc.oneof(fc.string({ unit: "binary" }), fc.json()),
      headerValue,
      headerValue,
      async (body, address, type) => {
        const headers = { "x-forwarded-for": address, "content-type": type };
        const response = await site.reportWidgetFailure(post(body, headers));
        expect([response.status, await response.text()]).toEqual([204, ""]);
        expect(site.alerts).toEqual([{ kind: "challenge_unavailable", reason: "widget" }]);
      },
    ),
  );
});
