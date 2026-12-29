import type { TestDatabase } from "@repo/db/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { contactLeads, contactRateLimits, type MsoSiteSchema } from "../db";
import { makeMsoSiteTestDatabase } from "../db/test-database";
import type { ContactAlert } from "./alerts";
import { handleContactRequest, MAX_BODY_BYTES } from "./handler";
import { INBOX_LIMIT, SENDER_LIMIT } from "./rate-limit";
import { makeHarness, post, SITE, testConfig, validRequest } from "./testing";

let database: TestDatabase<MsoSiteSchema>;
beforeAll(async () => {
  database = await makeMsoSiteTestDatabase();
});
afterAll(() => database.close());
beforeEach(async () => {
  await database.orm.delete(contactLeads);
  await database.orm.delete(contactRateLimits);
});
afterEach(() => vi.unstubAllGlobals());

const storedLeads = () => database.orm.select().from(contactLeads);
const failing = (statusCode: number | null) => async () => ({
  id: null,
  error: "provider message quoting thandi@example.com",
  statusCode,
});
/** Fails the way drizzle does: with the parameters in the message. */
const failStatement = () => {
  throw new Error("Failed query: insert … params: thandi@example.com, 203.0.113.7");
};
const brokenDatabase = (): TestDatabase<MsoSiteSchema> => {
  const db = { insert: failStatement, update: failStatement };
  return { ...database, handle: { db, read: db, pool: db } as never };
};
const expectNoPersonalData = (value: unknown) => {
  const text = JSON.stringify(value);
  for (const secret of ["thandi", "Thandi", "203.0.113.7", "stock app", "provider message"]) {
    expect(text).not.toContain(secret);
  }
};

describe("a valid enquiry", () => {
  it("is stored before it is emailed, with Reply-To set to the visitor", async () => {
    let storedAtSend = 0;
    const site = makeHarness(database, {
      send: async () => {
        storedAtSend = (await storedLeads()).length;
        return { id: "1", error: null, statusCode: null };
      },
    });
    const request = validRequest({
      company: "Nkosi Retail",
      service: "mobile-apps",
      budget: "unsure",
    });

    expect(await site.submit(post(request))).toMatchObject({
      status: 200,
      body: { status: "accepted" },
    });
    expect(storedAtSend).toBe(1);
    expect(await storedLeads()).toMatchObject([
      {
        submissionId: request.submissionId,
        name: "Thandi Nkosi",
        company: "Nkosi Retail",
        service: "mobile-apps",
        status: "notified",
        notifiedAt: expect.any(Date),
        consentAt: expect.any(Date),
        policyVersion: expect.stringMatching(/./),
      },
    ]);
    expect(site.attempts).toMatchObject([
      {
        to: testConfig.recipient,
        from: testConfig.sender,
        replyTo: "thandi@example.com",
        idempotencyKey: `lead-${request.submissionId}`,
      },
    ]);
    expect(site.alerts).toEqual([]);
  });

  it("arrives in the email as text, never as markup", async () => {
    const site = makeHarness(database);
    const script = `<script>alert("x")</script><img src=x onerror=alert(1)>`;
    await site.submit(post(validRequest({ name: script, message: script })));
    const html = renderToStaticMarkup(site.attempts[0]?.react);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toMatch(/<script|<img/);
  });

  it("sends the visitor a confirmation when that is switched on, once per address", async () => {
    const site = makeHarness(database, { config: { sendConfirmation: true } });
    await site.submit(post(validRequest()));
    await site.submit(post(validRequest({ email: "THANDI@example.com" })));
    expect(site.attempts.map((message) => message.to)).toEqual([
      testConfig.recipient,
      "thandi@example.com",
      testConfig.recipient,
    ]);
    expectNoPersonalData(renderToStaticMarkup(site.attempts[1]?.react));
  });

  it("stores no network address, and only a one-way code for the limit", async () => {
    await makeHarness(database).submit(post(validRequest()));
    expect(JSON.stringify(await storedLeads())).not.toContain("203.0.113.7");
    const keys = (await database.orm.select().from(contactRateLimits)).map((row) => row.key);
    expect(keys).toContainEqual(expect.stringMatching(/^sender:[0-9a-f]{64}$/));
  });
});

describe("requests that aren't a valid enquiry", () => {
  it("answers with field errors, and stores and sends nothing", async () => {
    const site = makeHarness(database);
    const reply = await site.submit(post({ ...validRequest({ email: "nope" }), consent: false }));
    expect(reply).toMatchObject({
      status: 422,
      body: {
        status: "invalid",
        fields: { email: expect.any(String), consent: expect.any(String) },
      },
    });
    expect(await storedLeads()).toEqual([]);
    expect(site.attempts).toEqual([]);
    expect(site.runtimesBuilt()).toBe(0);
  });

  it.each([
    ["broken JSON", post("{"), 400],
    ["an empty body", post(""), 400],
    ["JSON that isn't an object", post("[]"), 400],
    ["an unexpected field", post({ ...validRequest(), role: "admin" }), 400],
    ["invalid UTF-8", new Request(post(""), { method: "POST", body: new Uint8Array([0xff]) }), 400],
    ["a form post", post("name=a", { "content-type": "application/x-www-form-urlencoded" }), 415],
    ["an oversized body", post("a".repeat(MAX_BODY_BYTES + 1)), 413],
    ["another origin", post(validRequest(), { origin: "https://evil.example" }), 403],
    ["an opaque origin", post(validRequest(), { origin: "null" }), 403],
  ])("refuses %s", async (_, request, status) => {
    const site = makeHarness(database);
    expect(await site.submit(request)).toMatchObject({ status, body: { status: "rejected" } });
    expect(site.runtimesBuilt()).toBe(0);
    expect(site.alerts).toEqual([]);
  });

  it("refuses a request with no Origin", async () => {
    const request = post(validRequest());
    request.headers.delete("origin");
    expect(await makeHarness(database).submit(request)).toMatchObject({ status: 403 });
  });

  it("accepts the largest message in a three-byte script", async () => {
    const reply = await makeHarness(database).submit(
      post(validRequest({ message: "語".repeat(5000) })),
    );
    expect(reply.status).toBe(200);
  });
});

describe("spam controls", () => {
  it.each([{ website: "https://spam.example" }, { elapsedMs: 200 }])(
    "drops an automated submission without saying so: %j",
    async (patch) => {
      const site = makeHarness(database);
      expect(await site.submit(post(validRequest(patch)))).toMatchObject({
        status: 200,
        body: { status: "accepted" },
      });
      expect(await storedLeads()).toEqual([]);
      expect(site.attempts).toEqual([]);
    },
  );

  it("limits a burst from one address, even in parallel, and nobody else", async () => {
    const site = makeHarness(database);
    const replies = await Promise.all(
      Array.from({ length: SENDER_LIMIT.max + 4 }, () => site.submit(post(validRequest()))),
    );
    const limited = replies.filter((reply) => reply.status === 429);
    expect(limited).toHaveLength(4);
    expect(Number(limited[0]?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await storedLeads()).toHaveLength(SENDER_LIMIT.max);

    const other = await site.submit(post(validRequest(), { "x-forwarded-for": "198.51.100.9" }));
    expect(other.status).toBe(200);
  });

  it("keeps storing leads but stops emailing once the inbox limit is reached", async () => {
    const site = makeHarness(database);
    for (let sent = 0; sent <= INBOX_LIMIT.max; sent += 1) {
      await site.submit(post(validRequest(), { "x-forwarded-for": `198.51.100.${sent}` }));
    }
    expect(site.attempts).toHaveLength(INBOX_LIMIT.max);
    const leads = await storedLeads();
    expect(leads).toHaveLength(INBOX_LIMIT.max + 1);
    expect(leads.filter((lead) => lead.status === "undelivered")).toHaveLength(1);
    expect(site.alerts).toMatchObject([{ kind: "email_held" }]);
  });

  it("requires a Turnstile token when the check is on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_: string, init: { body: URLSearchParams }) =>
        Response.json({
          success: init.body.get("response") === "good",
          "error-codes": init.body.get("response") === "good" ? [] : ["invalid-input-response"],
        }),
      ),
    );
    const config = { turnstile: { secret: "s", siteKey: "k" } };
    const site = makeHarness(database, { config });
    expect(await site.submit(post(validRequest()))).toMatchObject({ status: 403 });
    expect(await site.submit(post(validRequest({ challenge: "bad" })))).toMatchObject({
      body: { status: "challenge_failed" },
    });
    expect(await storedLeads()).toEqual([]);
    expect(await site.submit(post(validRequest({ challenge: "good" })))).toMatchObject({
      body: { status: "accepted" },
    });
    expect(site.alerts).toEqual([]);
  });

  it("fails closed, and says why, when Turnstile can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));
    const site = makeHarness(database, { config: { turnstile: { secret: "s", siteKey: "k" } } });
    expect(await site.submit(post(validRequest({ challenge: "t" })))).toMatchObject({
      status: 503,
    });
    expect(await storedLeads()).toEqual([]);
    expect(site.alerts).toEqual([{ kind: "challenge_unavailable", reason: "unavailable" }]);
  });
});

describe("repeats", () => {
  it("stores and emails one enquiry however many times it is sent", async () => {
    const site = makeHarness(database);
    const request = validRequest();
    const replies = await Promise.all([1, 2, 3].map(() => site.submit(post(request))));
    replies.push(await site.submit(post(request)));
    expect(replies.map((reply) => reply.body)).toEqual(
      Array.from({ length: 4 }, () => ({ status: "accepted" })),
    );
    expect(await storedLeads()).toHaveLength(1);
    expect(site.attempts).toHaveLength(1);
  });
});

describe("failures", () => {
  it("accepts the enquiry when email fails but it was stored", async () => {
    const site = makeHarness(database, { send: failing(503) });
    const request = validRequest();
    expect(await site.submit(post(request))).toMatchObject({ body: { status: "accepted" } });
    expect(site.attempts).toHaveLength(3);
    expect(await storedLeads()).toMatchObject([{ status: "undelivered", notifiedAt: null }]);
    expect(site.alerts).toEqual([
      { kind: "email_failed", reason: "http_503", reference: request.submissionId },
    ]);
    expectNoPersonalData(site.alerts);
  });

  it("doesn't retry an email the provider refuses outright", async () => {
    const site = makeHarness(database, { send: failing(422) });
    await site.submit(post(validRequest()));
    expect(site.attempts).toHaveLength(1);
    expect(site.alerts).toMatchObject([{ kind: "email_failed", reason: "http_422" }]);
  });

  it("still emails the enquiry when the database is down", async () => {
    const site = makeHarness(brokenDatabase());
    expect(await site.submit(post(validRequest()))).toMatchObject({ body: { status: "accepted" } });
    expect(site.attempts).toHaveLength(1);
    expect(site.alerts.map((alert) => alert.kind)).toContain("storage_failed");
    expectNoPersonalData(site.alerts);
  });

  it("still limits a burst when the database is down", async () => {
    const site = makeHarness(brokenDatabase());
    for (let sent = 0; sent < SENDER_LIMIT.max; sent += 1) await site.submit(post(validRequest()));
    expect(await site.submit(post(validRequest()))).toMatchObject({ status: 429 });
  });

  it("says so when the enquiry could be neither stored nor emailed", async () => {
    const site = makeHarness(brokenDatabase(), { send: failing(null) });
    expect(await site.submit(post(validRequest()))).toMatchObject({
      status: 503,
      body: { status: "unavailable" },
    });
    expect(site.alerts.map((alert) => alert.kind)).toEqual(
      expect.arrayContaining(["storage_failed", "email_failed"]),
    );
  });

  it("changes nothing for the visitor when only the confirmation fails", async () => {
    const site = makeHarness(database, {
      config: { sendConfirmation: true },
      send: async (message) =>
        message.to === testConfig.recipient
          ? { id: "1", error: null, statusCode: null }
          : { id: null, error: "bounced", statusCode: 422 },
    });
    expect(await site.submit(post(validRequest()))).toMatchObject({ body: { status: "accepted" } });
    expect(await storedLeads()).toMatchObject([{ status: "notified" }]);
    expect(site.alerts).toMatchObject([{ kind: "confirmation_failed", reason: "http_422" }]);
  });

  it("masks an unexpected error, and reports it without its message", async () => {
    const alerts: ContactAlert[] = [];
    const response = await handleContactRequest(post(validRequest()), {
      mode: { kind: "live", config: testConfig },
      report: (alert) => void alerts.push(alert),
      runtime: () => {
        throw new TypeError("boom for thandi@example.com");
      },
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(alerts).toMatchObject([
      { kind: "unexpected", reason: "TypeError", frames: expect.stringContaining("at ") },
    ]);
    expectNoPersonalData(alerts);
  });
});

describe("modes", () => {
  it("previews validation and the confirmation, touching nothing", async () => {
    const site = makeHarness(database, { mode: { kind: "preview" } });
    expect(await site.submit(post(validRequest()))).toMatchObject({
      status: 200,
      body: { status: "demo" },
    });
    expect(await site.submit(post(validRequest({ email: "nope" })))).toMatchObject({ status: 422 });
    expect(site.runtimesBuilt()).toBe(0);
    expect(site.attempts).toEqual([]);
    expect(await storedLeads()).toEqual([]);
  });

  it("is unavailable, never a demo, when the configuration is incomplete", async () => {
    const site = makeHarness(database, {
      mode: { kind: "misconfigured", problems: ["RESEND_API_KEY"] },
    });
    expect(await site.submit(post(validRequest()))).toMatchObject({
      status: 503,
      body: { status: "unavailable" },
    });
    expect(site.alerts).toEqual([{ kind: "misconfigured", reason: "RESEND_API_KEY" }]);
  });

  it("is unavailable, quietly, when it is switched off", async () => {
    const site = makeHarness(database, { mode: { kind: "disabled" } });
    expect(await site.submit(post(validRequest()))).toMatchObject({ status: 503 });
    expect(site.alerts).toEqual([]);
  });

  it("treats a proxy's host as the site's own", async () => {
    const request = post(validRequest(), {
      host: "10.0.0.1",
      "x-forwarded-host": new URL(SITE).host,
    });
    expect(await makeHarness(database).submit(request)).toMatchObject({ status: 200 });
  });
});
