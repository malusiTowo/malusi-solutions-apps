import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { habits, smsMessages } from "../db";
import { asUser, type GraphQLHarness, makeGraphQLHarness } from "./test-graphql";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** Each run is a real GraphQL execution against Postgres; the CI fuzz job does 1000. */
const PROPERTY_TIMEOUT_MS = 180_000;

/**
 * Adversarial lookups against the real schema: whatever id or caller a client
 * supplies, the only rows that can come back are the caller's own. A lookup may
 * fail (Postgres refuses a NUL byte, for instance), but only ever as a masked
 * error — never with another user's data.
 */

const ALICE = "user_alice";
const SECRET_BODY = "alice-secret-body";
const SECRET_NUMBER = "+27831234567";

let harness: GraphQLHarness;

beforeAll(async () => {
  harness = await makeGraphQLHarness();
  await harness.database.orm.insert(smsMessages).values([
    { messageId: "msg_alice", userId: ALICE, toNumber: SECRET_NUMBER, body: SECRET_BODY },
    { messageId: "msg_unowned", userId: null, toNumber: SECRET_NUMBER, body: SECRET_BODY },
  ]);
  await harness.database.orm
    .insert(habits)
    .values({ userId: ALICE, name: SECRET_BODY, color: "lime" });
});

afterAll(async () => {
  await harness.dispose();
});

const SMS_MESSAGE = /* GraphQL */ `
  query SmsMessage($messageId: String!) {
    smsMessage(messageId: $messageId) {
      messageId
      toNumber
      body
    }
  }
`;

const EVERYTHING = /* GraphQL */ `
  query {
    habits {
      name
    }
    smsMessages {
      body
    }
  }
`;

const messageIds = fc.oneof(
  fc.string(),
  fc.string({ unit: "grapheme" }),
  fc.string({ unit: "binary" }),
  fc.constantFrom(
    "msg_alice",
    "msg_unowned",
    "MSG_ALICE",
    "msg_alice ",
    "%",
    "msg_%",
    "' or 1=1 --",
  ),
);

/** Ids a caller could hold that are not Alice's — including near-misses of hers. */
const otherCallers = fc
  .oneof(
    fc.string({ minLength: 1 }),
    fc.constantFrom("USER_ALICE", "User_Alice", " user_alice", "user_alice ", "user_alic", "%"),
  )
  .filter((id) => id !== ALICE);

const leaks = (value: unknown): boolean => {
  const text = JSON.stringify(value);
  return text.includes(SECRET_BODY) || text.includes(SECRET_NUMBER);
};

describe("smsMessage (fuzz)", () => {
  it(
    "never returns Alice's or an unowned message to anyone else, whatever the id",
    async () => {
      await fc.assert(
        fc.asyncProperty(otherCallers, messageIds, async (caller, messageId) => {
          const result = await harness.execute(asUser(caller), SMS_MESSAGE, { messageId });
          expect(leaks(result)).toBe(false);
          if (result.errors !== undefined) {
            for (const error of result.errors) {
              expect(["INTERNAL_SERVER_ERROR", "UNAUTHENTICATED", "FORBIDDEN"]).toContain(
                error.extensions["code"],
              );
            }
          }
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    "returns Alice only her own message, and only for its exact id",
    async () => {
      await fc.assert(
        fc.asyncProperty(messageIds, async (messageId) => {
          const result = await harness.execute(asUser(ALICE), SMS_MESSAGE, { messageId });
          const found = (result.data as { smsMessage: { messageId: string } | null } | undefined)
            ?.smsMessage;
          if (found) expect(found.messageId).toBe("msg_alice");
          if (messageId !== "msg_alice") expect(found ?? null).toBeNull();
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("list queries (fuzz)", () => {
  it(
    "never show another caller any of Alice's rows",
    async () => {
      await fc.assert(
        fc.asyncProperty(otherCallers, async (caller) => {
          const result = await harness.execute(asUser(caller), EVERYTHING);
          expect(leaks(result)).toBe(false);
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
