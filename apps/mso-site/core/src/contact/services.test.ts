import { Effect, Either, Fiber, TestClock, TestContext } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Challenge, turnstileLayer } from "./challenge";
import { makeLead } from "./leads";
import { LeadMailer, leadMailerLayer } from "./mailer";
import { senderSubject } from "./rate-limit";
import { testConfig, validRequest } from "./testing";

afterEach(() => vi.unstubAllGlobals());

/** Run with a clock that jumps ahead, so timeouts and backoff cost no real time. */
const runFast = <A, E>(program: Effect.Effect<A, E>) =>
  Effect.gen(function* () {
    const fiber = yield* Effect.fork(Effect.either(program));
    yield* TestClock.adjust("1 minute");
    return yield* Fiber.join(fiber);
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

const { submissionId, name, email, message } = validRequest();
const lead = makeLead(
  { name, email, message, company: "", service: "", budget: "", consent: true },
  submissionId,
  new Date(0),
);

describe("email delivery", () => {
  it("gives up on a provider that never answers, after three attempts with one key", async () => {
    const sendEmail = vi.fn(() => new Promise<never>(() => {}));
    const layer = leadMailerLayer({ resend: undefined as never, sendEmail }, testConfig);
    const result = await runFast(
      Effect.flatMap(LeadMailer, (mailer) => mailer.notify(lead)).pipe(Effect.provide(layer)),
    );
    expect(Either.getLeft(result)).toMatchObject({ value: { reason: "timeout" } });
    expect(sendEmail).toHaveBeenCalledTimes(3);
    expect(
      new Set(
        sendEmail.mock.calls.map(
          ([sent]: unknown[]) => (sent as { idempotencyKey: string }).idempotencyKey,
        ),
      ).size,
    ).toBe(1);
  });
});

describe("turnstile", () => {
  const verify = (token = "token") =>
    runFast(
      Effect.flatMap(Challenge, (challenge) => challenge.verify(token)).pipe(
        Effect.provide(turnstileLayer("secret")),
      ),
    );

  it.each([
    [{ success: false, "error-codes": ["timeout-or-duplicate"] }, "rejected"],
    [{ success: false }, "rejected"],
    [{ success: false, "error-codes": ["internal-error"] }, "unavailable"],
    [{ success: false, "error-codes": ["invalid-input-secret"] }, "bad_secret"],
    [{ success: "true" }, "unavailable"],
    [null, "unavailable"],
  ])("reads %j as %s", async (body, reason) => {
    vi.stubGlobal("fetch", async () => Response.json(body));
    expect(Either.getLeft(await verify())).toMatchObject({ value: { reason } });
  });

  it("treats silence as unavailable", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => {}));
    expect(Either.getLeft(await verify())).toMatchObject({ value: { reason: "unavailable" } });
  });
});

describe("senderSubject", () => {
  it("keeps an IPv4 address whole", () => {
    expect(senderSubject("203.0.113.7")).toBe("203.0.113.7");
  });

  it("puts one IPv6 network in one bucket, however it is written", () => {
    expect(senderSubject("2001:db8:0:1::5")).toBe("2001:db8:0:1");
    expect(senderSubject("2001:0DB8:0000:0001:ffff:1:2:3")).toBe("2001:db8:0:1");
    expect(senderSubject("2001:db8::1")).toBe("2001:db8:0:0");
    expect(senderSubject("::1")).toBe("0:0:0:0");
  });
});
