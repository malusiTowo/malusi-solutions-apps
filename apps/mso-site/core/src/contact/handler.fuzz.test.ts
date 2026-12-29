import type { TestDatabase } from "@repo/db/testing";
import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MsoSiteSchema } from "../db";
import { makeMsoSiteTestDatabase } from "../db/test-database";
import { decodeReply } from "./reply";
import { makeHarness, post, validRequest } from "./testing";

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
