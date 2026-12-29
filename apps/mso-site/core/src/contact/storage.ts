import type { DbError } from "@repo/db";
import { sqlStateOf } from "@repo/db";
import { Data, Effect } from "effect";
import { Database, unsafeUnscopedQuery } from "../db";

/**
 * A database call failed or took too long. It carries no cause: drizzle's errors
 * quote the statement's parameters, which here are a visitor's details.
 */
export class StorageError extends Data.TaggedError("StorageError")<{
  readonly operation: string;
  readonly reason: string;
}> {}

const TIMEOUT = "4 seconds";

const toStorageError = (error: DbError): StorageError =>
  new StorageError({ operation: error.operation, reason: sqlStateOf(error) ?? "unreachable" });

/** Binds the audited escape hatch to one database, with a deadline on every statement. */
export const makeStorage =
  (database: Database["Type"], justification: string) =>
  <A>(
    operation: string,
    run: (db: Database["Type"]["db"]) => PromiseLike<A>,
  ): Effect.Effect<A, StorageError> =>
    unsafeUnscopedQuery(operation, justification, ({ db }) => run(db)).pipe(
      Effect.provideService(Database, database),
      Effect.mapError(toStorageError),
      Effect.timeoutFail({
        duration: TIMEOUT,
        onTimeout: () => new StorageError({ operation, reason: "timeout" }),
      }),
    );
