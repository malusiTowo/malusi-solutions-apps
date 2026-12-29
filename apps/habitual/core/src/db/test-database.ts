import { fileURLToPath } from "node:url";
import { makeTestDatabase, type TestDatabase, testDatabaseLayer } from "@repo/db/testing";
import type { Layer } from "effect";
import { Database, type HabitualSchema } from "./client";
import * as schema from "./schema";

/**
 * Test-only: a PGlite database migrated with Habitual's committed migrations, so
 * integration tests run against the DDL production runs. Never import this from a
 * runtime path — PGlite is a dev dependency.
 */
export const makeHabitualTestDatabase = (): Promise<TestDatabase<HabitualSchema>> =>
  makeTestDatabase(schema, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });

export const habitualTestDatabaseLayer = (
  database: TestDatabase<HabitualSchema>,
): Layer.Layer<Database> => testDatabaseLayer(Database, database);
