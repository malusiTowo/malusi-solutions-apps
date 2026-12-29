import { fileURLToPath } from "node:url";
import { makeTestDatabase, type TestDatabase } from "@repo/db/testing";
import type { MsoSiteSchema } from "./client";
import * as schema from "./schema";

/** Test-only: PGlite with the committed migrations applied. */
export const makeMsoSiteTestDatabase = (): Promise<TestDatabase<MsoSiteSchema>> =>
  makeTestDatabase(schema, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
