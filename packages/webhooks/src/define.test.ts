import { createHmac, timingSafeEqual } from "node:crypto";
import { Cause, Effect, Either, Exit, Layer, ManagedRuntime } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import {
  type DefineWebhookOptions,
  defineWebhook,
  receiveWebhook,
  summarizeCause,
  type WebhookAdapter,
  type WebhookOutcome,
  webhookResponse,
} from "./define";
import { WebhookLedger, WebhookLedgerError } from "./ledger";
import { makeMemoryLedger, type MemoryLedger } from "./testing";

/**
 * The pipeline against a toy provider: `x-id`, `x-ts` and `x-sig` (an HMAC of
 * `${ts}.${body}`), with a JSON body `{ id?, type }`.
 */

const SECRET = "toy-secret";
const NOW = new Date("2026-12-28T12:00:00Z");
const nowSeconds = Math.floor(NOW.getTime() / 1000);

interface ToyEvent {
  readonly id?: string;
  readonly type: string;
}

const sign = (body: string, ts: number, secret = SECRET) =>
  createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");

const toy: WebhookAdapter<{ readonly ts: number }, ToyEvent> = {
  provider: "toy",
  maxBodyBytes: 1024,
  hasSignatureHeaders: (headers) => headers.has("x-sig") && headers.has("x-ts"),
  verify: ({ rawBody, headers, secret, now }) => {
    const ts = Number(headers.get("x-ts"));
    const expected = Buffer.from(sign(rawBody, ts, secret));
    const actual = Buffer.from(headers.get("x-sig") ?? "");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return Either.left("invalid_signature");
    }
    return Math.abs(now.getTime() / 1000 - ts) > 300 ? Either.left("stale") : Either.right({ ts });
  },
  parse: ({ rawBody }) => {
    const json: unknown = JSON.parse(rawBody);
    return typeof json === "object" && json !== null && "type" in json && json.type !== "unknown"
      ? Either.right(json as ToyEvent)
      : Either.left("unknown_event");
  },
  eventId: (event) => event.id,
  eventType: (event) => event.type,
};

const request = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/webhooks/toy", { method: "POST", body, headers });

const signed = (event: unknown, ts = nowSeconds) => {
  const body = JSON.stringify(event);
  return request(body, { "x-ts": String(ts), "x-sig": sign(body, ts) });
};

let ledger: MemoryLedger;
let runtimes: Array<ManagedRuntime.ManagedRuntime<WebhookLedger, never>> = [];

const runtimeFor = (layer: Layer.Layer<WebhookLedger>) => {
  const runtime = ManagedRuntime.make(layer);
  runtimes.push(runtime);
  return runtime;
};

afterEach(async () => {
  await Promise.all(runtimes.map((runtime) => runtime.dispose()));
  runtimes = [];
});

const setup = (
  overrides: Partial<DefineWebhookOptions<{ readonly ts: number }, ToyEvent, never>> = {},
  clock: { now: number } = { now: NOW.getTime() },
) => {
  ledger = makeMemoryLedger({ now: () => clock.now });
  const handled: Array<ToyEvent> = [];
  const options: DefineWebhookOptions<{ readonly ts: number }, ToyEvent, never> = {
    ...toy,
    secret: SECRET,
    runtime: runtimeFor(ledger.layer),
    now: () => new Date(clock.now),
    handle: (event) => Effect.sync(() => handled.push(event)),
    onOutcome: () => {},
    ...overrides,
  };
  return { options, handled, route: defineWebhook(options) };
};

const statusOf = async (route: (r: Request) => Promise<Response>, req: Request) =>
  (await route(req)).status;

describe("defineWebhook: before the ledger", () => {
  it("answers 501 when unconfigured or disabled, before reading anything", async () => {
    const { route: noSecret } = setup({ secret: undefined });
    expect(await statusOf(noSecret, signed({ id: "e1", type: "x" }))).toBe(501);
    const { route: blank } = setup({ secret: "   " });
    expect(await statusOf(blank, signed({ id: "e1", type: "x" }))).toBe(501);
    const { route: disabled, handled } = setup({ enabled: false });
    expect(await statusOf(disabled, signed({ id: "e1", type: "x" }))).toBe(501);
    expect(handled).toEqual([]);
  });

  it("answers 400 without signature headers, and 413 for an oversized body", async () => {
    const { route } = setup();
    expect(await statusOf(route, request("{}"))).toBe(400);
    expect(await statusOf(route, request("{}", { "x-sig": "abc" }))).toBe(400);
    const big = JSON.stringify({ id: "e1", type: "x", pad: "x".repeat(2000) });
    expect(await statusOf(route, signed(JSON.parse(big)))).toBe(413);
    expect(
      await statusOf(
        route,
        request("{}", { "x-sig": "a", "x-ts": "1", "content-length": "999999" }),
      ),
    ).toBe(413);
  });

  it("answers 401 for a tampered, mis-keyed or stale signature, and runs nothing", async () => {
    const { route, handled } = setup();
    const body = JSON.stringify({ id: "e1", type: "x" });
    const tampered = request(body.replace("x", "y"), {
      "x-ts": String(nowSeconds),
      "x-sig": sign(body, nowSeconds),
    });
    expect(await statusOf(route, tampered)).toBe(401);
    const wrongKey = request(body, {
      "x-ts": String(nowSeconds),
      "x-sig": sign(body, nowSeconds, "other"),
    });
    expect(await statusOf(route, wrongKey)).toBe(401);
    const stale = await route(signed({ id: "e1", type: "x" }, nowSeconds - 3600));
    expect(stale.status).toBe(401);
    expect(await stale.text()).toBe("Stale webhook");
    expect(handled).toEqual([]);
    expect(ledger.rows.size).toBe(0);
  });

  it("acknowledges unknown shapes, invalid JSON and missing event ids with 200 ignored", async () => {
    const { route, handled } = setup();
    for (const req of [
      signed({ id: "e1", type: "unknown" }),
      signed({ type: "x" }),
      signed({ id: "", type: "x" }),
      signed({ id: "x".repeat(256), type: "x" }),
      request("not json", { "x-ts": String(nowSeconds), "x-sig": sign("not json", nowSeconds) }),
      request("", { "x-ts": String(nowSeconds), "x-sig": sign("", nowSeconds) }),
    ]) {
      const response = await route(req);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true, ignored: true });
    }
    expect(handled).toEqual([]);
    expect(ledger.rows.size).toBe(0);
  });

  it("fails closed when an adapter throws during verification", async () => {
    const { route, handled } = setup({
      verify: () => {
        throw new Error("adapter bug");
      },
    });
    expect(await statusOf(route, signed({ id: "e1", type: "x" }))).toBe(401);
    expect(handled).toEqual([]);
  });
});

describe("defineWebhook: claim, handle, settle", () => {
  it("runs the handler once for an event delivered twice, and records the duplicate", async () => {
    const { route, handled } = setup();
    const first = await route(signed({ id: "e1", type: "x" }));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: true });
    const second = await route(signed({ id: "e1", type: "x" }));
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ received: true, duplicate: true });
    expect(handled).toHaveLength(1);
    expect(ledger.row("toy", "e1")).toMatchObject({
      status: "processed",
      attempts: 1,
      duplicates: 1,
      claimToken: null,
    });
  });

  it("keys the ledger by provider, so two providers' equal ids never collide", async () => {
    const { options, handled } = setup();
    const other = defineWebhook({ ...options, provider: "other" });
    await defineWebhook(options)(signed({ id: "e1", type: "x" }));
    expect(await statusOf(other, signed({ id: "e1", type: "x" }))).toBe(200);
    expect(handled).toHaveLength(2);
  });

  it("marks a failed handler and lets the provider's retry re-claim and re-run it", async () => {
    let fail = true;
    const handled: Array<string> = [];
    const { route } = setup({
      handle: (event) =>
        fail
          ? Effect.fail({ _tag: "DbError", reason: "connection", message: "db down" })
          : Effect.sync(() => handled.push(event.type)),
    });
    expect(await statusOf(route, signed({ id: "e1", type: "x" }))).toBe(500);
    expect(ledger.row("toy", "e1")).toMatchObject({
      status: "failed",
      attempts: 1,
      lastError: "DbError: connection",
      claimToken: null,
    });
    fail = false;
    expect(await statusOf(route, signed({ id: "e1", type: "x" }))).toBe(200);
    expect(handled).toEqual(["x"]);
    expect(ledger.row("toy", "e1")).toMatchObject({
      status: "processed",
      attempts: 2,
      lastError: null,
    });
  });

  it("treats a defect or a timeout in the handler as a failure", async () => {
    const { route: dying } = setup({ handle: () => Effect.die(new Error("crash")) });
    expect(await statusOf(dying, signed({ id: "e1", type: "x" }))).toBe(500);
    expect(ledger.row("toy", "e1")?.status).toBe("failed");

    const { route: slow } = setup({ handle: () => Effect.never, handlerTimeout: "20 millis" });
    expect(await statusOf(slow, signed({ id: "e2", type: "x" }))).toBe(500);
    expect(ledger.row("toy", "e2")).toMatchObject({
      status: "failed",
      lastError: expect.stringContaining("WebhookHandlerTimeout"),
    });
  });

  it("answers 409 to a duplicate while the first delivery still holds the claim", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { route, handled } = setup({
      handle: (event) =>
        Effect.promise(() => gate).pipe(Effect.tap(() => Effect.sync(() => handled.push(event)))),
    });
    const first = route(signed({ id: "e1", type: "x" }));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(await statusOf(route, signed({ id: "e1", type: "x" }))).toBe(409);
    release();
    expect((await first).status).toBe(200);
    expect(handled).toHaveLength(1);
  });

  it("lets a retry take over a claim whose lease expired (the first instance crashed)", async () => {
    const clock = { now: NOW.getTime() };
    const { options, handled } = setup({}, clock);
    // A delivery claimed the event and then died without settling.
    await Effect.runPromise(
      ledger.claim({ provider: "toy", eventId: "e1", eventType: "x", payloadHash: "h" }),
    );
    const route = defineWebhook(options);
    expect(await statusOf(route, signed({ id: "e1", type: "x" }))).toBe(409);
    clock.now += 301_000;
    expect(
      await statusOf(route, signed({ id: "e1", type: "x" }, Math.floor(clock.now / 1000))),
    ).toBe(200);
    expect(handled).toHaveLength(1);
    expect(ledger.row("toy", "e1")).toMatchObject({ status: "processed", attempts: 2 });
  });

  it("answers 500 without running the handler when the ledger cannot claim", async () => {
    const handled: Array<ToyEvent> = [];
    const broken = Layer.succeed(WebhookLedger, {
      claim: () =>
        Effect.fail(new WebhookLedgerError({ operation: "claim", cause: "database unavailable" })),
      markProcessed: () => Effect.void,
      markFailed: () => Effect.void,
    });
    const outcome = await receiveWebhook(signed({ id: "e1", type: "x" }), {
      ...toy,
      secret: SECRET,
      now: () => NOW,
      runtime: runtimeFor(broken),
      handle: (event) => Effect.sync(() => handled.push(event)),
    });
    expect(outcome).toMatchObject({ _tag: "Failed", stage: "claim" });
    expect(webhookResponse(outcome).status).toBe(500);
    expect(handled).toEqual([]);
  });

  it("answers 500 when the runtime cannot even be built", async () => {
    const outcome = await receiveWebhook(signed({ id: "e1", type: "x" }), {
      ...toy,
      secret: SECRET,
      now: () => NOW,
      runtime: runtimeFor(Layer.effect(WebhookLedger, Effect.dieMessage("no DATABASE_URL"))),
      handle: () => Effect.void,
    });
    expect(outcome).toMatchObject({ _tag: "Failed", stage: "claim" });
  });

  it("answers 500 when processing succeeded but the ledger could not record it", async () => {
    const memory = makeMemoryLedger();
    const forgetful = Layer.succeed(WebhookLedger, {
      ...memory,
      markProcessed: () =>
        Effect.fail(new WebhookLedgerError({ operation: "markProcessed", cause: "lost" })),
    });
    let runs = 0;
    const outcome = await receiveWebhook(signed({ id: "e1", type: "x" }), {
      ...toy,
      secret: SECRET,
      now: () => NOW,
      runtime: runtimeFor(forgetful),
      handle: () => Effect.sync(() => (runs += 1)),
    });
    expect(outcome).toMatchObject({ _tag: "Failed", stage: "settle" });
    expect(webhookResponse(outcome).status).toBe(500);
    expect(runs).toBe(1);
    // The claim is still held, so a prompt retry waits rather than double-applying.
    expect(memory.row("toy", "e1")?.status).toBe("processing");
  });

  it("lets only one of many concurrent deliveries run the handler", async () => {
    const { route, handled } = setup({
      handle: (event) => Effect.sleep("5 millis").pipe(Effect.andThen(() => handled.push(event))),
    });
    const statuses = await Promise.all(
      Array.from({ length: 8 }, () => statusOf(route, signed({ id: "e1", type: "x" }))),
    );
    expect(handled).toHaveLength(1);
    expect(statuses.filter((status) => status === 200)).toHaveLength(1);
    expect(statuses.filter((status) => status === 409)).toHaveLength(7);
  });
});

describe("outcome reporting", () => {
  it("summarizes a failure without its payload", () => {
    expect(summarizeCause(Cause.fail({ _tag: "SmsError", reason: "provider" }))).toBe(
      "SmsError: provider",
    );
    expect(summarizeCause(Cause.die(new TypeError("bad")))).toBe("TypeError: bad");
    expect(summarizeCause(Cause.fail("plain"))).toBe("plain");
    expect(summarizeCause(Cause.fail("x".repeat(1000)))).toHaveLength(500);
  });

  it("maps every outcome to its documented status", () => {
    const cases: ReadonlyArray<readonly [WebhookOutcome, number]> = [
      [{ _tag: "NotConfigured", provider: "p" }, 501],
      [{ _tag: "Rejected", provider: "p", reason: "missing_headers" }, 400],
      [{ _tag: "Rejected", provider: "p", reason: "unreadable_body" }, 400],
      [{ _tag: "Rejected", provider: "p", reason: "too_large" }, 413],
      [{ _tag: "Rejected", provider: "p", reason: "invalid_signature" }, 401],
      [{ _tag: "Rejected", provider: "p", reason: "stale" }, 401],
      [{ _tag: "Ignored", provider: "p", eventId: null, reason: "x" }, 200],
      [{ _tag: "Duplicate", provider: "p", eventId: "e", eventType: "t" }, 200],
      [{ _tag: "InFlight", provider: "p", eventId: "e", eventType: "t" }, 409],
      [{ _tag: "Processed", provider: "p", eventId: "e", eventType: "t", attempt: 1 }, 200],
      [
        {
          _tag: "Failed",
          provider: "p",
          eventId: "e",
          eventType: "t",
          stage: "handler",
          cause: Cause.empty,
        },
        500,
      ],
    ];
    for (const [outcome, status] of cases) expect(webhookResponse(outcome).status).toBe(status);
  });

  it("never runs the program when the exit is a runtime-level failure", async () => {
    const outcome = await receiveWebhook(signed({ id: "e1", type: "x" }), {
      ...toy,
      secret: SECRET,
      now: () => NOW,
      runtime: { runPromiseExit: () => Promise.resolve(Exit.die("boom")) },
      handle: () => Effect.void,
    });
    expect(outcome._tag).toBe("Failed");
  });
});
