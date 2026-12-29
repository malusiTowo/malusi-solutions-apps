import { type AuthContext, CurrentUser, withUserTenant } from "@repo/api";
import { anonymous, sessionAuth } from "@repo/auth";
import type { TestDatabase } from "@repo/db/testing";
import { type SendResult, SmsError, SmsProvider, SmsStatusRank } from "@repo/sms";
import { eq } from "drizzle-orm";
import { Effect, Exit, Layer } from "effect";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HabitualSchema } from "../db/client";
import { smsMessages } from "../db/schema";
import { applyStatusEvent } from "../db/sms";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "../db/test-database";
import { sendSms, text, toSmsRows } from "./send";

const result: SendResult = {
  status: "queued",
  templateId: "tpl_1",
  templateName: "otp",
  recipients: [
    { messageId: "msg_1", to: "+27831234567", channel: "sms", body: "Your code is 4291" },
    { messageId: "msg_2", to: "+27831234567", channel: "whatsapp", body: "Your code is 4291" },
  ],
};

describe("toSmsRows", () => {
  it("writes one row per (recipient, channel) pair the send fanned out to", () => {
    const rows = toSmsRows("user_2abc", "key-1", result);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.messageId)).toEqual(["msg_1", "msg_2"]);
    expect(rows.map((row) => row.channel)).toEqual(["sms", "whatsapp"]);
  });

  it("stamps the rank matching the status so webhooks can only move it forward", () => {
    const [row] = toSmsRows("user_2abc", "key-1", result);
    expect(row?.status).toBe("queued");
    expect(row?.statusRank).toBe(10);
  });

  it("carries the idempotency key and sender onto every row", () => {
    const rows = toSmsRows("user_2abc", "key-1", result);
    expect(rows.every((row) => row.idempotencyKey === "key-1")).toBe(true);
    expect(rows.every((row) => row.userId === "user_2abc")).toBe(true);
  });
});

const fakeProvider = (send: () => Effect.Effect<SendResult, SmsError>) =>
  Layer.succeed(SmsProvider, {
    send,
    status: () => Effect.fail(new SmsError({ reason: "not_found", message: "no" })),
    activities: () => Effect.succeed([]),
    lookup: () =>
      Effect.succeed({
        phoneNumber: "+27831234567",
        isValid: true,
        lineType: "mobile",
        carrierName: null,
        countryCode: "ZA",
      }),
  });

const SENDER: AuthContext = sessionAuth({ userId: "user_2abc", sessionId: "sess_1" });

let database: TestDatabase<HabitualSchema>;

beforeAll(async () => {
  database = await makeHabitualTestDatabase();
});

afterAll(async () => {
  await database.close();
});

beforeEach(async () => {
  await database.pg.exec("truncate sms_messages");
});

/** `sendSms` as the resolver runs it: the tenant is resolved from the caller. */
const send = (auth: AuthContext, provider: () => Effect.Effect<SendResult, SmsError>) =>
  Effect.runPromiseExit(
    Effect.provide(
      withUserTenant(sendSms({ to: "+27831234567", body: text("hi"), sandbox: true })),
      Layer.mergeAll(
        habitualTestDatabaseLayer(database),
        fakeProvider(provider),
        Layer.succeed(CurrentUser, auth),
      ),
    ),
  );

const rows = () => database.orm.select().from(smsMessages).orderBy(smsMessages.messageId);

const webhook = (messageId: string, status: "delivered" | "sent") =>
  Effect.runPromise(
    Effect.provide(
      applyStatusEvent({
        messageId,
        direction: "outbound",
        toNumber: "",
        status,
        statusRank: SmsStatusRank[status],
        lastEventAt: new Date(),
      }),
      habitualTestDatabaseLayer(database),
    ),
  );

describe("sendSms", () => {
  it("logs a row per recipient, owned by the sender, after a successful send", async () => {
    const exit = await send(SENDER, () => Effect.succeed(result));

    expect(Exit.isSuccess(exit)).toBe(true);
    const logged = await rows();
    expect(logged.map((row) => row.messageId)).toEqual(["msg_1", "msg_2"]);
    expect(logged.every((row) => row.userId === SENDER.userId)).toBe(true);
  });

  it("does not write anything when the provider rejects the send", async () => {
    const exit = await send(SENDER, () =>
      Effect.fail(new SmsError({ reason: "rate_limited", message: "slow" })),
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(await rows()).toHaveLength(0);
  });

  it("fails without sending or writing when there is no signed-in user", async () => {
    let sent = false;
    const exit = await send(anonymous, () =>
      Effect.sync(() => {
        sent = true;
        return result;
      }),
    );

    expect(Exit.isFailure(exit)).toBe(true);
    expect(sent).toBe(false);
    expect(await rows()).toHaveLength(0);
  });
});

/**
 * The send path and the webhook path race for every row. Whichever lands first,
 * the row must end up owned by the sender and carrying the webhook's progress.
 */
describe("send/webhook race", () => {
  it("claims a row the delivery webhook wrote first, keeping its status", async () => {
    await webhook("msg_1", "delivered");

    await send(SENDER, () => Effect.succeed(result));

    const [row] = await database.orm
      .select()
      .from(smsMessages)
      .where(eq(smsMessages.messageId, "msg_1"));
    expect(row).toMatchObject({
      userId: SENDER.userId,
      status: "delivered",
      toNumber: "+27831234567",
      body: "Your code is 4291",
    });
  });

  it("lets a later webhook advance status without touching ownership", async () => {
    await send(SENDER, () => Effect.succeed(result));
    await webhook("msg_1", "delivered");
    // Out of order: a stale `sent` must not regress `delivered`.
    await webhook("msg_1", "sent");

    const [row] = await database.orm
      .select()
      .from(smsMessages)
      .where(eq(smsMessages.messageId, "msg_1"));
    expect(row).toMatchObject({ userId: SENDER.userId, status: "delivered" });
  });

  it("never claims an unowned inbound row whose provider id collides with a send", async () => {
    await database.orm.insert(smsMessages).values({
      messageId: "msg_1",
      direction: "inbound",
      userId: null,
      toNumber: "+27830000000",
      fromNumber: "+27839999999",
      status: "received",
      statusRank: SmsStatusRank.received,
      body: "a stranger's inbound text",
    });

    await send(SENDER, () => Effect.succeed(result));

    const [inbound] = await database.orm
      .select()
      .from(smsMessages)
      .where(eq(smsMessages.messageId, "msg_1"));
    expect(inbound).toMatchObject({
      direction: "inbound",
      userId: null,
      fromNumber: "+27839999999",
      body: "a stranger's inbound text",
    });
    // The non-colliding recipient is still recorded for the sender.
    const [other] = await database.orm
      .select()
      .from(smsMessages)
      .where(eq(smsMessages.messageId, "msg_2"));
    expect(other?.userId).toBe(SENDER.userId);
  });

  it("never reassigns a row that already belongs to another user", async () => {
    await database.orm.insert(smsMessages).values({
      messageId: "msg_1",
      userId: "user_other",
      toNumber: "+27830000000",
      body: "someone else's",
    });

    await send(SENDER, () => Effect.succeed(result));

    const [row] = await database.orm
      .select()
      .from(smsMessages)
      .where(eq(smsMessages.messageId, "msg_1"));
    expect(row).toMatchObject({ userId: "user_other", body: "someone else's" });
  });
});
