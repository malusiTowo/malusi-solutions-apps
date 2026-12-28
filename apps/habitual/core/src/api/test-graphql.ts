import type { AuthContext } from "@repo/api";
import {
  anonymous,
  type AuthConfigInput,
  layerAuthConfig,
  type OrgRole,
  RolePermissions,
  sessionAuth,
} from "@repo/auth";
import type { TestDatabase } from "@repo/db/testing";
import {
  BillingCatalog,
  type BillingConfigInput,
  layerBillingConfig,
  type Payments,
} from "@repo/payments";
import { Layer, ManagedRuntime } from "effect";
import { makeHabitualCatalog } from "../billing";
import { type ExecutionResult, graphql } from "graphql";
import type { HabitualSchema } from "../db/client";
import { habitualTestDatabaseLayer, makeHabitualTestDatabase } from "../db/test-database";
import { type AppEnv, makeAppLayer } from "./runtime";
import { schema } from "./schema";

/**
 * Test-only: the real schema and resolvers over a PGlite database, so a test can
 * act as any caller and see exactly what a client would.
 */

export const asUser = (userId: string): AuthContext =>
  sessionAuth({ userId, sessionId: `sess_${userId}` });

/** A signed-in user with `orgId` active, holding `role`'s permissions. */
export const asMember = (userId: string, orgId: string, role: OrgRole): AuthContext =>
  sessionAuth({
    userId,
    sessionId: `sess_${userId}`,
    orgId,
    orgRole: role,
    orgPermissions: RolePermissions[role],
  });

export const anonymousCaller: AuthContext = anonymous;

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

export interface GraphQLHarnessOptions {
  readonly auth?: AuthConfigInput;
  /** A stand-in for Stripe, e.g. `makeFakePayments().layer` from `@repo/payments/testing`. */
  readonly payments?: Layer.Layer<Payments>;
  readonly billing?: BillingConfigInput;
  /** The price that sells `pro` in the test environment. */
  readonly proPriceId?: string;
}

export const makeGraphQLHarness = async (
  options: GraphQLHarnessOptions = {},
): Promise<GraphQLHarness> => {
  const database = await makeHabitualTestDatabase();
  const runtime = ManagedRuntime.make(
    makeAppLayer({
      database: habitualTestDatabaseLayer(database),
      authConfig: layerAuthConfig(options.auth ?? {}),
      billingConfig: layerBillingConfig(options.billing ?? {}),
      billingCatalog: Layer.succeed(BillingCatalog, makeHabitualCatalog(options.proPriceId)),
      ...(options.payments === undefined ? {} : { payments: options.payments }),
    }),
  );
  return {
    database,
    runtime,
    execute: (caller, source, variableValues) =>
      graphql({ schema, source, variableValues, contextValue: { auth: caller, runtime } }),
    dispose: async () => {
      await runtime.dispose();
      await database.close();
    },
  };
};
