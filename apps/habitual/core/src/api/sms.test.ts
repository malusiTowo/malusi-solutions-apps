import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { AuthContext } from "@repo/api";
import { anonymous, layerAuthConfig, sessionAuth } from "@repo/auth";
import type { DatabaseHandle } from "@repo/db";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { Layer, ManagedRuntime } from "effect";
import { type ExecutionResult, graphql } from "graphql";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Database, type HabitualSchema } from "../db/client";
import * as dbSchema from "../db/schema";
import { type AppEnv, makeAppLayer } from "./runtime";
import { schema } from "./schema";

/**
 * Ownership is enforced by the SQL predicate, so this runs the real resolver
 * against a real Postgres (PGlite, in-process) migrated with the committed
 * migrations — a mocked query builder could not tell a missing filter apart.
 */

const ALICE = "user_alice";
const BOB = "user_bob";

const asUser = (userId: string): AuthContext =>
  sessionAuth({ userId, sessionId: `sess_${userId}` });

const SMS_MESSAGE = /* GraphQL */ `
  query SmsMessage($messageId: String!) {
    smsMessage(messageId: $messageId) {
      messageId
      userId
      toNumber
      body
    }
  }
`;

let pg: PGlite;
let runtime: ManagedRuntime.ManagedRuntime<AppEnv, never>;

const smsMessage = (auth: AuthContext, messageId: string): Promise<ExecutionResult> =>
  graphql({
    schema,
    source: SMS_MESSAGE,
    variableValues: { messageId },
    contextValue: { auth, runtime },
  });

beforeAll(async () => {
  pg = new PGlite();
  const orm = drizzle(pg, { schema: dbSchema });
  await migrate(orm, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });

  await orm.insert(dbSchema.smsMessages).values([
    {
      messageId: "msg_alice",
      userId: ALICE,
      toNumber: "+27831234567",
      body: "Alice's private message",
    },
    {
      messageId: "msg_inbound",
      direction: "inbound",
      userId: null,
      toNumber: "+27830000000",
      fromNumber: "+27839999999",
      body: "Unmatched inbound message",
    },
  ]);

  // `getSmsMessage` reaches only `read`; the PGlite driver shares drizzle's
  // Postgres query builder, so the SQL it runs is the SQL production runs.
  const handle = { db: orm, read: orm } as unknown as DatabaseHandle<HabitualSchema>;
  runtime = ManagedRuntime.make(
    makeAppLayer({ database: Layer.succeed(Database, handle), authConfig: layerAuthConfig() }),
  );
});

afterAll(async () => {
  await runtime.dispose();
  await pg.close();
});

describe("smsMessage authorization", () => {
  it("returns a message to the user who sent it", async () => {
    const result = await smsMessage(asUser(ALICE), "msg_alice");

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({
      smsMessage: {
        messageId: "msg_alice",
        userId: ALICE,
        toNumber: "+27831234567",
        body: "Alice's private message",
      },
    });
  });

  it("does not return another user's message", async () => {
    const result = await smsMessage(asUser(BOB), "msg_alice");

    expect(result.errors).toBeUndefined();
    expect(result.data).toEqual({ smsMessage: null });
  });

  it("answers another user's message exactly like a nonexistent one", async () => {
    const foreign = await smsMessage(asUser(BOB), "msg_alice");
    const missing = await smsMessage(asUser(BOB), "msg_does_not_exist");

    expect(foreign).toEqual(missing);
  });

  it("does not return inbound messages that have no owner", async () => {
    for (const user of [ALICE, BOB]) {
      const result = await smsMessage(asUser(user), "msg_inbound");

      expect(result.errors).toBeUndefined();
      expect(result.data).toEqual({ smsMessage: null });
    }
  });

  it("rejects an anonymous caller", async () => {
    const result = await smsMessage(anonymous, "msg_alice");

    expect(result.data).toEqual({ smsMessage: null });
    expect(result.errors?.map((error) => error.extensions["code"])).toEqual(["UNAUTHENTICATED"]);
  });
});
