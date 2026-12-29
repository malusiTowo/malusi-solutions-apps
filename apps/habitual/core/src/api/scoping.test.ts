import { requireRow } from "@repo/db";
import { eq, sql } from "@repo/db/orm";
import { provideTenant } from "@repo/db/tenant";
import { SmsStatusRank } from "@repo/sms";
import { Effect } from "effect";
import { GraphQLError } from "graphql";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyStatusEvent,
  getSmsMessage,
  habits,
  recordSend,
  scopedQuery,
  smsMessages,
  unsafeUnscopedQuery,
  users,
} from "../db";
import { habitScope } from "../db/scopes";
import { runEffect } from "./builder";
import { anonymousCaller, asUser, type GraphQLHarness, makeGraphQLHarness } from "./test-graphql";

/**
 * Cross-tenant isolation for every query Habitual exposes, through the real
 * schema. `sms.test.ts` pins the original `smsMessage` IDOR; this covers the rest
 * of the surface and the error reasons a client sees.
 */

const ALICE = "user_alice";
const BOB = "user_bob";
const CAROL = "user_carol"; // has no rows at all

let harness: GraphQLHarness;

const HABITS = /* GraphQL */ `
  query {
    habits {
      name
      userId
    }
  }
`;

const SMS_MESSAGES = /* GraphQL */ `
  query {
    smsMessages {
      messageId
      userId
    }
  }
`;

const SMS_MESSAGE = /* GraphQL */ `
  query SmsMessage($messageId: String!) {
    smsMessage(messageId: $messageId) {
      messageId
      body
    }
  }
`;

const CREATE_HABIT = /* GraphQL */ `
  mutation CreateHabit($input: CreateHabitInput!) {
    createHabit(input: $input) {
      name
      userId
    }
  }
`;

beforeAll(async () => {
  harness = await makeGraphQLHarness();
});

afterAll(async () => {
  await harness.dispose();
});

beforeEach(async () => {
  const { orm, pg } = harness.database;
  await pg.exec("truncate habits, sms_messages, users");
  await orm.insert(habits).values([
    { userId: ALICE, name: "Alice runs", color: "lime" },
    { userId: BOB, name: "Bob reads", color: "blue" },
  ]);
  await orm.insert(smsMessages).values([
    { messageId: "msg_alice", userId: ALICE, toNumber: "+27831234567", body: "Alice's" },
    { messageId: "msg_bob", userId: BOB, toNumber: "+27837654321", body: "Bob's" },
    {
      messageId: "msg_inbound",
      direction: "inbound",
      userId: null,
      toNumber: "+27830000000",
      body: "unowned",
    },
  ]);
});

describe("list queries", () => {
  it("habits returns only the caller's habits", async () => {
    expect(await harness.execute(asUser(ALICE), HABITS)).toEqual({
      data: { habits: [{ name: "Alice runs", userId: ALICE }] },
    });
    expect(await harness.execute(asUser(BOB), HABITS)).toEqual({
      data: { habits: [{ name: "Bob reads", userId: BOB }] },
    });
  });

  it("smsMessages returns only the caller's messages, never unowned inbound ones", async () => {
    expect(await harness.execute(asUser(ALICE), SMS_MESSAGES)).toEqual({
      data: { smsMessages: [{ messageId: "msg_alice", userId: ALICE }] },
    });
  });

  it("a user with no rows gets empty lists", async () => {
    expect(await harness.execute(asUser(CAROL), HABITS)).toEqual({ data: { habits: [] } });
    expect(await harness.execute(asUser(CAROL), SMS_MESSAGES)).toEqual({
      data: { smsMessages: [] },
    });
  });

  it("does not match a tenant id differing only by case", async () => {
    expect(await harness.execute(asUser("USER_ALICE"), HABITS)).toEqual({ data: { habits: [] } });
  });
});

describe("smsMessage by id", () => {
  it.each([
    ["another user's id", "msg_bob"],
    ["an unowned inbound id", "msg_inbound"],
    ["an empty id", ""],
    ["a SQL-like id", "msg_bob' OR '1'='1"],
    ["a LIKE wildcard", "msg_%"],
    ["a unicode id", "msg_bøb_💬"],
    ["a very long id", "m".repeat(10_000)],
  ])("answers %s with null", async (_label, messageId) => {
    expect(await harness.execute(asUser(ALICE), SMS_MESSAGE, { messageId })).toEqual({
      data: { smsMessage: null },
    });
  });

  it("cannot enumerate ids by aliasing many lookups in one operation", async () => {
    const ids = ["msg_alice", "msg_bob", "msg_inbound", "msg_1", "msg_2"];
    const source = `query { ${ids
      .map((id, i) => `m${i}: smsMessage(messageId: ${JSON.stringify(id)}) { messageId }`)
      .join(" ")} }`;

    const result = await harness.execute(asUser(CAROL), source);
    expect(result.errors).toBeUndefined();
    expect(Object.values(result.data ?? {})).toEqual(ids.map(() => null));
  });

  it.each([
    ["a number", 42],
    ["an array", ["msg_bob"]],
    ["an object", { $ne: null }],
    ["null", null],
  ])("rejects %s for messageId during variable coercion", async (_label, messageId) => {
    const result = await harness.execute(asUser(ALICE), SMS_MESSAGE, { messageId });
    expect(result.data).toBeUndefined();
    expect(result.errors?.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain("Bob's");
  });
});

describe("writes", () => {
  it("createHabit stamps the caller as owner", async () => {
    const result = await harness.execute(asUser(BOB), CREATE_HABIT, {
      input: { name: "Bob swims", color: "purple", repeatDays: [1] },
    });
    expect(result).toEqual({ data: { createHabit: { name: "Bob swims", userId: BOB } } });
  });

  it("createHabit has no way to name another owner", async () => {
    const result = await harness.execute(asUser(BOB), CREATE_HABIT, {
      input: { name: "Planted", color: "purple", repeatDays: [], userId: ALICE },
    });
    expect(result.data).toBeUndefined();
    expect(result.errors?.[0]?.message).toMatch(/userId/);
    const alice = await harness.database.orm.select().from(habits).where(eq(habits.userId, ALICE));
    expect(alice.map((row) => row.name)).toEqual(["Alice runs"]);
  });

  it("an anonymous caller cannot read or write anything", async () => {
    for (const [source, variables] of [
      [HABITS, undefined],
      [SMS_MESSAGES, undefined],
      [SMS_MESSAGE, { messageId: "msg_alice" }],
      [CREATE_HABIT, { input: { name: "x", color: "lime", repeatDays: [] } }],
    ] as const) {
      const result = await harness.execute(anonymousCaller, source, variables);
      expect(result.errors?.map((error) => error.extensions["code"])).toEqual(["UNAUTHENTICATED"]);
    }
    expect(await harness.database.orm.select().from(habits)).toHaveLength(2);
  });
});

describe("message lifecycle", () => {
  it("send, then webhook, then read: visible to the owner, null to anyone else", async () => {
    const asAlice = provideTenant({ tenantId: ALICE, kind: "user" });
    await harness.runtime.runPromise(
      asAlice(
        recordSend([
          { messageId: "msg_new", toNumber: "+27831111111", body: "fresh", status: "queued" },
        ]),
      ),
    );
    await harness.runtime.runPromise(
      applyStatusEvent({
        messageId: "msg_new",
        direction: "outbound",
        toNumber: "",
        status: "delivered",
        statusRank: SmsStatusRank.delivered,
        lastEventAt: new Date(),
      }),
    );

    const owner = await harness.runtime.runPromise(asAlice(getSmsMessage("msg_new")));
    expect(owner).toMatchObject({ userId: ALICE, status: "delivered", body: "fresh" });
    expect(await harness.execute(asUser(BOB), SMS_MESSAGE, { messageId: "msg_new" })).toEqual({
      data: { smsMessage: null },
    });
  });

  it("a row reassigned to another user disappears for its previous owner", async () => {
    await harness.database.orm
      .update(smsMessages)
      .set({ userId: BOB })
      .where(eq(smsMessages.messageId, "msg_alice"));
    expect(await harness.execute(asUser(ALICE), SMS_MESSAGE, { messageId: "msg_alice" })).toEqual({
      data: { smsMessage: null },
    });
  });
});

const rejection = async (promise: Promise<unknown>): Promise<GraphQLError> => {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof GraphQLError))
    throw new Error(`expected a GraphQLError, got ${String(error)}`);
  return error;
};

describe("error reasons as a client sees them", () => {
  const ctx = () => ({ auth: asUser(ALICE), runtime: harness.runtime });

  it("reports a unique violation (23505) as CONFLICT without quoting the database", async () => {
    const insertUser = unsafeUnscopedQuery("user.create", "test: identity table", ({ db }) =>
      db.insert(users).values({ clerkId: "user_dup" }),
    );
    await runEffect(ctx(), insertUser);

    const error = await rejection(runEffect(ctx(), insertUser));
    expect(error.extensions["code"]).toBe("CONFLICT");
    // A classified error carries no originalError, so Yoga will not mask it — which
    // is exactly why its message must not name the table, constraint or value.
    expect(error.originalError).toBeUndefined();
    expect(error.message).not.toMatch(/users|clerk|user_dup|duplicate|insert/i);
  });

  it("reports a required row that is missing, or another user's, as NOT_FOUND", async () => {
    const getHabit = (name: string) =>
      scopedQuery("habit.get", habitScope, (t) => t.select(eq(habits.name, name)).limit(1)).pipe(
        Effect.flatMap(requireRow("habit.get")),
        provideTenant({ tenantId: ALICE, kind: "user" }),
      );

    const missing = await rejection(runEffect(ctx(), getHabit("Nope")));
    const foreign = await rejection(runEffect(ctx(), getHabit("Bob reads")));
    expect(missing.extensions["code"]).toBe("NOT_FOUND");
    expect({ message: foreign.message, code: foreign.extensions["code"] }).toEqual({
      message: missing.message,
      code: missing.extensions["code"],
    });
  });

  it("keeps an unclassified database failure masked", async () => {
    const error = await rejection(
      runEffect(
        ctx(),
        unsafeUnscopedQuery("broken", "test: provokes a syntax error", ({ db }) =>
          db.execute(sql`selec 1`),
        ),
      ),
    );
    expect(error.extensions["code"]).toBe("INTERNAL_SERVER_ERROR");
    expect(error.message).toBe("Internal server error");
    expect(error.originalError).toBeDefined();
  });

  it("reports a cross-tenant insert as FORBIDDEN, writing nothing", async () => {
    const plant = scopedQuery("habit.create", habitScope, (t) =>
      t.insert({ userId: BOB, name: "Planted", color: "lime" }),
    ).pipe(provideTenant({ tenantId: ALICE, kind: "user" }));

    const error = await rejection(runEffect(ctx(), plant));
    expect(error.extensions["code"]).toBe("FORBIDDEN");
    expect(error.message).toBe("Forbidden");
    const bob = await harness.database.orm.select().from(habits).where(eq(habits.userId, BOB));
    expect(bob.map((row) => row.name)).toEqual(["Bob reads"]);
  });
});
