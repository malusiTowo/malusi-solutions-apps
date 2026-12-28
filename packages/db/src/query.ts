import type { PgTable } from "drizzle-orm/pg-core";
import { type Context, Effect, Exit, Runtime } from "effect";
import { DbError } from "./errors";
import type { DatabaseHandle, Transaction } from "./handle";
import type { TenantColumnOf, TenantKindColumnOf, TenantScope } from "./scope";
import { bindTenantTable, type StatementExecutor, type TenantTable } from "./scoped";
import { type CurrentTenant, requireTenant, type Tenant, TenantError } from "./tenant";

/**
 * Generic, product-agnostic query helpers, bound once to a product's `Database` tag
 * so call sites never pass it. Every helper wraps a drizzle promise in an Effect
 * that fails with `DbError`, classified by SQLSTATE where the cause is the
 * request's (see `errors.ts`).
 *
 * There are exactly two ways to reach the database, and both are greppable:
 *
 * - `scopedQuery` / `scopedTransaction` — tenant-owned data. The tenant predicate
 *   is added to every statement and the tenant column is stamped on every insert;
 *   the call site never writes either.
 *
 *     scopedQuery("habit.list", habitScope, (t) => t.select().orderBy(desc(habits.createdAt)))
 *
 * - `unsafeUnscopedQuery` / `unsafeUnscopedTransaction` — everything else: webhook
 *   and system paths that legitimately cross tenants, identity tables, probes. Each
 *   takes a justification, recorded on a `db.unscoped` span, so every use states
 *   in review why it may ignore tenancy.
 *
 * There is deliberately no `findOne`/`insertOne` repository layer beyond that:
 * with a typed schema the query builder *is* the API.
 */

/** Carries a failed `Exit` out through drizzle's throw-to-rollback contract. */
class RollbackSignal {
  constructor(readonly exit: Exit.Exit<unknown, unknown>) {}
}

/** A scoped table runs inside a scoped transaction through this, on the transaction's tenant. */
export interface TenantTransaction {
  readonly tenant: Tenant;
  readonly query: <
    T extends PgTable,
    K extends TenantColumnOf<T>,
    KK extends TenantKindColumnOf<T> | undefined,
    A,
  >(
    scope: TenantScope<T, K, KK>,
    f: (table: TenantTable<T, K, KK>) => PromiseLike<A>,
  ) => Effect.Effect<A, DbError | TenantError>;
}

export interface DatabaseOps<Self, TSchema extends Record<string, unknown>> {
  /**
   * Statements against one tenant-owned table, as `CurrentTenant`. Fails closed
   * with `TenantError` when there is no tenant, it is malformed, or it is of a
   * kind the table is not owned by.
   */
  readonly scopedQuery: <
    T extends PgTable,
    K extends TenantColumnOf<T>,
    KK extends TenantKindColumnOf<T> | undefined,
    A,
  >(
    operation: string,
    scope: TenantScope<T, K, KK>,
    f: (table: TenantTable<T, K, KK>) => PromiseLike<A>,
  ) => Effect.Effect<A, DbError | TenantError, Self | CurrentTenant>;

  /**
   * Interactive transaction over the WebSocket pool. The tenant is read once, when
   * the transaction opens, so every statement in it runs as the same tenant. A
   * typed failure in the body rolls back and is re-raised intact.
   */
  readonly scopedTransaction: <A, E, R>(
    operation: string,
    f: (tx: TenantTransaction) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | DbError | TenantError, Self | R | CurrentTenant>;

  /** Any drizzle query, ignoring tenancy. `justification` says why that is correct here. */
  readonly unsafeUnscopedQuery: <A>(
    operation: string,
    justification: string,
    f: (handle: DatabaseHandle<TSchema>) => PromiseLike<A>,
  ) => Effect.Effect<A, DbError, Self>;

  /** Interactive transaction ignoring tenancy. Same contract as `scopedTransaction`. */
  readonly unsafeUnscopedTransaction: <A, E, R>(
    operation: string,
    justification: string,
    f: (tx: Transaction<TSchema>) => Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E | DbError, Self | R>;
}

const attempt = <A>(
  operation: string,
  f: () => PromiseLike<A>,
): Effect.Effect<A, DbError | TenantError> =>
  Effect.tryPromise({
    try: () => Promise.resolve(f()),
    // A scoped builder refuses a cross-tenant write by throwing a `TenantError`
    // from inside the callback; it must surface as itself, not as a database fault.
    catch: (cause) => (cause instanceof TenantError ? cause : DbError.fromCause(operation, cause)),
  });

/** Denials are logged with the operation and rule only — never row contents. */
const logDenial =
  (operation: string) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
    Effect.tapError(self, (error) =>
      error instanceof TenantError
        ? Effect.logWarning("tenant access denied").pipe(
            Effect.annotateLogs({ operation, reason: error.reason, detail: error.detail }),
          )
        : Effect.void,
    );

const requireJustification = (operation: string, justification: string): Effect.Effect<void> =>
  justification.trim() === ""
    ? Effect.dieMessage(`unsafeUnscopedQuery(${operation}) needs a justification`)
    : Effect.void;

/** Bind the helpers above to one product's `Database` tag. */
export const makeOps = <Self, TSchema extends Record<string, unknown>>(
  tag: Context.Tag<Self, DatabaseHandle<TSchema>>,
): DatabaseOps<Self, TSchema> => {
  /**
   * Run `f` on the pool, rolling back on a failed Exit. Shared by both transaction
   * flavours, which differ only in what they hand the body.
   */
  const runTransaction = <A, E, R>(
    operation: string,
    f: (tx: Transaction<TSchema>) => Effect.Effect<A, E, R>,
  ): Effect.Effect<A, E | DbError, Self | R> =>
    Effect.gen(function* () {
      const handle = yield* tag;
      const runtime = yield* Effect.runtime<R>();
      const runExit = Runtime.runPromiseExit(runtime);

      const exit = yield* Effect.tryPromise({
        try: () =>
          handle.pool.transaction(async (tx) => {
            const inner = await runExit(f(tx));
            // Throwing is the only way to make drizzle issue a ROLLBACK; the Exit
            // rides on the thrown value so the caller's typed failure survives.
            if (Exit.isFailure(inner)) throw new RollbackSignal(inner);
            return inner;
          }),
        catch: (cause) =>
          cause instanceof RollbackSignal
            ? (cause.exit as Exit.Exit<A, E>)
            : DbError.fromCause(operation, cause),
      }).pipe(
        // A rolled-back body is not a database failure — recover its Exit and let
        // the `yield*` below re-raise the caller's own error type.
        Effect.catchAll((error) =>
          error instanceof DbError ? Effect.fail(error) : Effect.succeed(error),
        ),
      );

      return yield* exit;
    });

  const scopedQuery: DatabaseOps<Self, TSchema>["scopedQuery"] = (operation, scope, f) =>
    Effect.gen(function* () {
      const tenant = yield* requireTenant(scope.kinds);
      const handle = yield* tag;
      const executors: { read: StatementExecutor; write: StatementExecutor } = {
        read: handle.read,
        write: handle.db,
      };
      return yield* attempt(operation, () => f(bindTenantTable(scope, tenant, executors)));
    }).pipe(logDenial(operation));

  const scopedTransaction: DatabaseOps<Self, TSchema>["scopedTransaction"] = (operation, f) =>
    Effect.gen(function* () {
      const tenant = yield* requireTenant();
      return yield* runTransaction(operation, (tx) => {
        const executor: StatementExecutor = tx;
        return f({
          tenant,
          query: (scope, run) =>
            Effect.gen(function* () {
              if (!scope.kinds.includes(tenant.kind)) {
                return yield* new TenantError({
                  reason: "forbidden",
                  detail: `tenant kind "${tenant.kind}" cannot access data owned by ${scope.kinds.join("/")}`,
                });
              }
              const table = bindTenantTable(scope, tenant, { read: executor, write: executor });
              return yield* attempt(operation, () => run(table));
            }).pipe(logDenial(operation)),
        });
      });
    });

  const unsafeUnscopedQuery: DatabaseOps<Self, TSchema>["unsafeUnscopedQuery"] = (
    operation,
    justification,
    f,
  ) =>
    requireJustification(operation, justification).pipe(
      Effect.zipRight(tag),
      Effect.flatMap((handle) =>
        Effect.tryPromise({
          try: () => Promise.resolve(f(handle)),
          catch: (cause) => DbError.fromCause(operation, cause),
        }),
      ),
      Effect.withSpan("db.unscoped", {
        attributes: { "db.operation": operation, "db.unscoped.justification": justification },
      }),
    );

  const unsafeUnscopedTransaction: DatabaseOps<Self, TSchema>["unsafeUnscopedTransaction"] = (
    operation,
    justification,
    f,
  ) =>
    requireJustification(operation, justification).pipe(
      Effect.zipRight(runTransaction(operation, f)),
      Effect.withSpan("db.unscoped", {
        attributes: { "db.operation": operation, "db.unscoped.justification": justification },
      }),
    );

  return { scopedQuery, scopedTransaction, unsafeUnscopedQuery, unsafeUnscopedTransaction };
};
