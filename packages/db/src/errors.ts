import { Data, Effect } from "effect";

/**
 * Why a database operation failed, in the vocabulary `@repo/api` maps to transport
 * codes. Absent means unclassified: a server fault that must stay masked.
 */
export type DbErrorReason = "conflict" | "not_found" | "forbidden" | "invalid_request";

/**
 * A classified error reaches the client verbatim (see `@repo/api`'s `errors.ts`),
 * so its message is fixed per reason and never derived from the driver's: those
 * quote SQL, parameters, table and constraint names.
 */
const REASON_MESSAGES: Readonly<Record<DbErrorReason, string>> = {
  conflict: "The request conflicts with existing data",
  not_found: "Not found",
  forbidden: "Forbidden",
  invalid_request: "Invalid request",
};

/** Raised when any database operation fails. Generic — carries no domain meaning. */
export class DbError extends Data.TaggedError("DbError")<{
  readonly operation: string;
  readonly cause: unknown;
  readonly reason?: DbErrorReason;
}> {
  override get message(): string {
    return this.reason === undefined
      ? `Database operation failed: ${this.operation}`
      : REASON_MESSAGES[this.reason];
  }

  /** Wrap a driver failure, classifying it by SQLSTATE when it carries one. */
  static fromCause(operation: string, cause: unknown): DbError {
    const reason = classifySqlState(sqlStateOf(cause));
    return new DbError(reason === undefined ? { operation, cause } : { operation, cause, reason });
  }

  /** A row the operation requires does not exist (or is not the caller's). */
  static notFound(operation: string): DbError {
    return new DbError({ operation, cause: "no matching row", reason: "not_found" });
  }
}

/**
 * Only codes whose cause is the request rather than the server. Everything else —
 * connection failures, syntax errors, serialization failures — stays unclassified
 * and masked.
 */
const SQLSTATE_REASONS: Readonly<Record<string, DbErrorReason>> = {
  "23505": "conflict", // unique_violation
  "23P01": "conflict", // exclusion_violation
  "23503": "invalid_request", // foreign_key_violation
  "23502": "invalid_request", // not_null_violation
  "23514": "invalid_request", // check_violation
  "42501": "forbidden", // insufficient_privilege, which is also how RLS denies a write
};

export const classifySqlState = (code: string | undefined): DbErrorReason | undefined =>
  code !== undefined && Object.hasOwn(SQLSTATE_REASONS, code) ? SQLSTATE_REASONS[code] : undefined;

const SQLSTATE = /^[0-9A-Z]{5}$/;

/** Drivers wrap one another; a handful of levels covers drizzle over Neon over pg. */
const MAX_CAUSE_DEPTH = 8;

const readProperty = (value: object, key: string): unknown => {
  try {
    return Reflect.get(value, key);
  } catch {
    // A throwing getter or a revoked proxy is not a SQLSTATE.
    return undefined;
  }
};

/**
 * The SQLSTATE of the first error in the `cause` chain that has one.
 *
 * Neon's HTTP driver (`NeonDbError`), the pg protocol `DatabaseError` behind the
 * WebSocket pool and PGlite all expose it as `code`, and drizzle wraps each of
 * them in a `DrizzleQueryError` whose `cause` is the original. Node's own errors
 * also use `code` (`ECONNRESET`), which the five-character shape rules out.
 */
export const sqlStateOf = (error: unknown): string | undefined => {
  const seen = new Set<object>();
  let current = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (typeof current !== "object" || current === null || seen.has(current)) return undefined;
    seen.add(current);
    const code = readProperty(current, "code");
    if (typeof code === "string" && SQLSTATE.test(code)) return code;
    current = readProperty(current, "cause");
  }
  return undefined;
};

/**
 * Turn an empty result into `not_found` where a row is required, e.g.
 *
 *   scopedQuery("habit.get", habitScope, (t) => t.select(eq(habits.id, id)).limit(1))
 *     .pipe(Effect.flatMap(requireRow("habit.get")))
 *
 * Under a scoped query "missing" and "someone else's" are the same empty result,
 * so both answer `NOT_FOUND` and existence never leaks.
 */
export const requireRow =
  (operation: string) =>
  <A>(rows: ReadonlyArray<A>): Effect.Effect<A, DbError> => {
    const [row] = rows;
    return row === undefined ? Effect.fail(DbError.notFound(operation)) : Effect.succeed(row);
  };
