import type { AuthContext } from "@repo/api";
import type { TestDatabase } from "@repo/db/testing";
import { SentLive } from "@repo/sms";
import { Layer, ManagedRuntime } from "effect";
import { type ExecutionResult, graphql } from "graphql";
import type { HabitualSchema } from "../db/client";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "../db/test-database";
import type { AppEnv } from "./runtime";
import { schema } from "./schema";

/**
 * Test-only: the real schema and resolvers over a PGlite database, so a test can
 * act as any caller and see exactly what a client would.
 */

export const asUser = (userId: string): AuthContext => ({ userId, sessionId: `sess_${userId}` });
export const anonymousCaller: AuthContext = { userId: null, sessionId: null };

export interface GraphQLHarness {
  readonly database: TestDatabase<HabitualSchema>;
  readonly runtime: ManagedRuntime.ManagedRuntime<AppEnv, never>;
  readonly execute: (
    auth: AuthContext,
    source: string,
    variableValues?: Readonly<Record<string, unknown>>,
  ) => Promise<ExecutionResult>;
  readonly dispose: () => Promise<void>;
}

export const makeGraphQLHarness = async (): Promise<GraphQLHarness> => {
  const database = await makeHabitualTestDatabase();
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(habitualTestDatabaseLayer(database), SentLive),
  );
  return {
    database,
    runtime,
    execute: (auth, source, variableValues) =>
      graphql({ schema, source, variableValues, contextValue: { auth, runtime } }),
    dispose: async () => {
      await runtime.dispose();
      await database.close();
    },
  };
};
