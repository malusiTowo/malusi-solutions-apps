import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { type Context, Layer } from "effect";
import type { DatabaseHandle } from "./handle";

/**
 * In-process Postgres for integration tests — tenant scoping is enforced by SQL
 * predicates, and only a real planner can tell a missing one apart.
 *
 * Test-only: `@electric-sql/pglite` is a dev dependency here and of every consumer,
 * so nothing on a runtime path may import this subpath.
 */

export interface TestDatabase<TSchema extends Record<string, unknown>> {
  /** A handle whose `db`, `read` and `pool` all point at the one PGlite instance. */
  readonly handle: DatabaseHandle<TSchema>;
  /** The same database, typed as what it is, for fixtures and assertions. */
  readonly orm: PgliteDatabase<TSchema>;
  readonly pg: PGlite;
  readonly close: () => Promise<void>;
}

export interface TestDatabaseOptions {
  /** Apply a product's committed drizzle migrations, so tests run the real DDL. */
  readonly migrationsFolder?: string;
  /** Raw DDL for packages with no migrations of their own. */
  readonly setupSql?: string;
}

export const makeTestDatabase = async <TSchema extends Record<string, unknown>>(
  schema: TSchema,
  options: TestDatabaseOptions = {},
): Promise<TestDatabase<TSchema>> => {
  const pg = new PGlite();
  const orm = drizzle(pg, { schema });
  if (options.setupSql !== undefined) await pg.exec(options.setupSql);
  if (options.migrationsFolder !== undefined) {
    await migrate(orm, { migrationsFolder: options.migrationsFolder });
  }

  // PGlite's drizzle driver shares the Postgres query builder and dialect with both
  // Neon drivers, so the SQL a test runs is the SQL production runs. Its database
  // type is nominally different, hence the one cast. `client` is not backed: raw
  // Neon clients have no PGlite equivalent, and a test reaching for them should fail.
  const unbacked = new Proxy(
    {},
    {
      get: () => {
        throw new Error("makeTestDatabase: raw Neon clients are not available under PGlite");
      },
    },
  );
  const handle = {
    db: orm,
    read: orm,
    pool: orm,
    client: { http: unbacked, pool: unbacked },
  } as unknown as DatabaseHandle<TSchema>;

  return { handle, orm, pg, close: () => pg.close() };
};

/** Provide `tag` with a test database's handle. */
export const testDatabaseLayer = <Self, TSchema extends Record<string, unknown>>(
  tag: Context.Tag<Self, DatabaseHandle<TSchema>>,
  database: TestDatabase<TSchema>,
): Layer.Layer<Self> => Layer.succeed(tag, database.handle);
