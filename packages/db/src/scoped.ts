import { eq, isNull, type SQL, sql } from "drizzle-orm";
import type {
  IndexColumn,
  LockConfig,
  LockStrength,
  PgColumn,
  PgTable,
  PgUpdateSetSource,
} from "drizzle-orm/pg-core";
import { type AnyTenantScope, scopeColumns, type TenantScope } from "./scope";
import { type Tenant, TenantError } from "./tenant";

/**
 * Tenant-bound statement builders.
 *
 * These wrap drizzle's builders instead of returning them. Drizzle's types do drop
 * `where` once it has been called, but at runtime a second `.where()` silently
 * *replaces* the first — so a returned builder, reached through a cast, could shed
 * the tenant predicate. A wrapper exposes only methods that cannot: ordering,
 * paging, locking and `returning`. Anything a wrapper cannot express (joins,
 * aggregates across tenants) is a job for `unsafeUnscopedQuery`, where it is
 * visible in review.
 */

type Row<T extends PgTable> = T["$inferSelect"];
type Insert<T extends PgTable> = T["$inferInsert"];

/** The columns a scope writes itself: the tenant column and, if any, the kind column. */
type OwnedKeys<K extends string, KK extends string | undefined> = K | Exclude<KK, undefined>;

/**
 * An insert row for a scoped table. The tenant columns may be omitted — they are
 * stamped from `CurrentTenant` — and if present must already equal it, or the
 * insert is refused.
 */
export type ScopedInsertValue<
  T extends PgTable,
  K extends string,
  KK extends string | undefined,
> = Omit<Insert<T>, OwnedKeys<K, KK>> & {
  readonly [P in OwnedKeys<K, KK> & keyof Insert<T>]?: Insert<T>[P];
};

/** The insert row of a scope, e.g. `ScopeInsert<typeof habitScope>`. */
export type ScopeInsert<S> =
  S extends TenantScope<infer T, infer K, infer KK> ? ScopedInsertValue<T, K, KK> : never;

/** An update for a scoped table. Reassigning a row's tenant is not expressible. */
export type ScopedUpdateSet<
  T extends PgTable,
  K extends string,
  KK extends string | undefined,
> = Omit<PgUpdateSetSource<T>, OwnedKeys<K, KK>>;

export interface ScopedConflictUpdate<
  T extends PgTable,
  K extends string,
  KK extends string | undefined,
> {
  readonly target: IndexColumn | ReadonlyArray<IndexColumn>;
  readonly set: ScopedUpdateSet<T, K, KK>;
  readonly targetWhere?: SQL;
  /** ANDed with the ownership guard, never instead of it. */
  readonly setWhere?: SQL;
  /**
   * Also take over a conflicting row whose tenant column is NULL — one a system
   * path wrote before its owner was known, such as a delivery webhook that beat
   * the send it reports on. A row owned by another tenant is never touched.
   */
  readonly claimUnowned?: boolean;
}

export interface ScopedSelect<R> extends PromiseLike<Array<R>> {
  orderBy(...columns: Array<PgColumn | SQL | SQL.Aliased>): ScopedSelect<R>;
  limit(limit: number): ScopedSelect<R>;
  offset(offset: number): ScopedSelect<R>;
  /** Row lock. Only meaningful inside `scopedTransaction`. */
  for(strength: LockStrength, config?: LockConfig): ScopedSelect<R>;
}

export interface ScopedMutation<R> extends PromiseLike<unknown> {
  returning(): PromiseLike<Array<R>>;
}

export interface ScopedInsert<
  T extends PgTable,
  K extends string,
  KK extends string | undefined,
> extends ScopedMutation<Row<T>> {
  /** On conflict with another tenant's row this is a no-op, exactly as for one's own. */
  onConflictDoNothing(config?: {
    readonly target?: IndexColumn | ReadonlyArray<IndexColumn>;
    readonly where?: SQL;
  }): ScopedMutation<Row<T>>;
  /** Updates the conflicting row only if it belongs to the current tenant. */
  onConflictDoUpdate(config: ScopedConflictUpdate<T, K, KK>): ScopedMutation<Row<T>>;
}

/** One table, bound to one tenant. Every statement it builds carries the tenant predicate. */
export interface TenantTable<T extends PgTable, K extends string, KK extends string | undefined> {
  readonly tenant: Tenant;
  /** Rows owned by the tenant, narrowed by `where`. Replica-routed outside a transaction. */
  select(where?: SQL): ScopedSelect<Row<T>>;
  insert(
    values: ScopedInsertValue<T, K, KK> | ReadonlyArray<ScopedInsertValue<T, K, KK>>,
  ): ScopedInsert<T, K, KK>;
  /** `where` is required: a whole-tenant update has to be asked for with an explicit `sql\`true\``. */
  update(set: ScopedUpdateSet<T, K, KK>, where: SQL): ScopedMutation<Row<T>>;
  delete(where: SQL): ScopedMutation<Row<T>>;
}

// -- the drizzle surface the wrappers drive ---------------------------------------

interface SelectBuilder extends PromiseLike<Array<unknown>> {
  orderBy(...columns: Array<PgColumn | SQL | SQL.Aliased>): SelectBuilder;
  limit(limit: number): SelectBuilder;
  offset(offset: number): SelectBuilder;
  for(strength: LockStrength, config?: LockConfig): SelectBuilder;
}

interface MutationBuilder extends PromiseLike<unknown> {
  returning(): PromiseLike<Array<unknown>>;
}

interface InsertBuilder extends MutationBuilder {
  onConflictDoNothing(config?: {
    target?: IndexColumn | IndexColumn[];
    where?: SQL;
  }): MutationBuilder;
  onConflictDoUpdate(config: {
    target: IndexColumn | IndexColumn[];
    set: Record<string, unknown>;
    targetWhere?: SQL;
    setWhere?: SQL;
  }): MutationBuilder;
}

/**
 * What a tenant table needs from a drizzle database or transaction. Both
 * `NeonHttpDatabase` and the pool's transaction handle satisfy it; it is narrowed
 * to the four entry points so nothing else can be reached from a scoped callback.
 */
export interface StatementExecutor {
  select(): { from(table: PgTable): { where(where: SQL): Dynamic<SelectBuilder> } };
  insert(table: PgTable): {
    values(values: Array<Record<string, unknown>>): Dynamic<InsertBuilder>;
  };
  update(table: PgTable): {
    set(values: Record<string, unknown>): { where(where: SQL): Dynamic<MutationBuilder> };
  };
  delete(table: PgTable): { where(where: SQL): Dynamic<MutationBuilder> };
}

/**
 * Drizzle's default builders drop each method from the type once it is called,
 * which no re-callable interface can describe. `$dynamic()` keeps them all; which
 * of them a caller may reach is the wrappers' decision, not drizzle's.
 */
interface Dynamic<B> {
  $dynamic(): B;
}

class Select<R> implements ScopedSelect<R> {
  readonly #builder: SelectBuilder;
  constructor(builder: SelectBuilder) {
    this.#builder = builder;
  }
  orderBy(...columns: Array<PgColumn | SQL | SQL.Aliased>): ScopedSelect<R> {
    return new Select(this.#builder.orderBy(...columns));
  }
  limit(limit: number): ScopedSelect<R> {
    return new Select(this.#builder.limit(limit));
  }
  offset(offset: number): ScopedSelect<R> {
    return new Select(this.#builder.offset(offset));
  }
  for(strength: LockStrength, config?: LockConfig): ScopedSelect<R> {
    return new Select(this.#builder.for(strength, config));
  }
  // oxlint-disable-next-line unicorn/no-thenable
  then<A = Array<R>, B = never>(
    onfulfilled?: ((rows: Array<R>) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return (this.#builder as PromiseLike<Array<R>>).then(onfulfilled, onrejected);
  }
}

class Mutation<R> implements ScopedMutation<R> {
  readonly #builder: MutationBuilder;
  constructor(builder: MutationBuilder) {
    this.#builder = builder;
  }
  returning(): PromiseLike<Array<R>> {
    return this.#builder.returning() as PromiseLike<Array<R>>;
  }
  // oxlint-disable-next-line unicorn/no-thenable
  then<A = unknown, B = never>(
    onfulfilled?: ((result: unknown) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.#builder.then(onfulfilled, onrejected);
  }
}

// -- binding ----------------------------------------------------------------------

const conjoin = (first: SQL, second: SQL | undefined): SQL =>
  second === undefined ? first : sql`((${first}) and (${second}))`;

// `Array.isArray` narrows to `any[]`, which says nothing about a `ReadonlyArray`.
const isList = <A>(value: A | ReadonlyArray<A>): value is ReadonlyArray<A> => Array.isArray(value);

const asList = <A>(value: A | ReadonlyArray<A>): Array<A> => (isList(value) ? [...value] : [value]);

/**
 * Reject a value that names an owned column with anything but the current
 * tenant's value. Thrown rather than returned because it runs inside the drizzle
 * callback; `scopedQuery` lifts it back into the Effect error channel intact.
 */
const assertOwnedValue = (
  operation: "insert" | "update",
  record: Readonly<Record<string, unknown>>,
  key: string,
  expected: string,
): void => {
  if (!Object.hasOwn(record, key)) return;
  const value = record[key];
  if (value === undefined || value === expected) return;
  throw new TenantError({
    reason: "forbidden",
    detail: `${operation} would write column "${key}" for a different tenant`,
  });
};

export const bindTenantTable = <T extends PgTable, K extends string, KK extends string | undefined>(
  scope: AnyTenantScope & { readonly table: T; readonly column: K; readonly kindColumn: KK },
  tenant: Tenant,
  executors: { readonly read: StatementExecutor; readonly write: StatementExecutor },
): TenantTable<T, K, KK> => {
  const columns = scopeColumns(scope);
  const owned: Array<readonly [string, string]> = [[scope.column, tenant.tenantId]];
  if (scope.kindColumn !== undefined) owned.push([scope.kindColumn, tenant.kind]);

  const ownership =
    columns.kind === undefined
      ? eq(columns.tenant, tenant.tenantId)
      : conjoin(eq(columns.tenant, tenant.tenantId), eq(columns.kind, tenant.kind));

  const ownedOrUnowned = sql`((${ownership}) or (${isNull(columns.tenant)}))`;

  const stamp = (
    operation: "insert" | "update",
    record: Readonly<Record<string, unknown>>,
  ): Record<string, unknown> => {
    const stamped: Record<string, unknown> = { ...record };
    for (const [key, value] of owned) {
      assertOwnedValue(operation, record, key, value);
      stamped[key] = value;
    }
    return stamped;
  };

  /** An update never needs to write the owned columns, so they are stripped, not stamped. */
  const stripOwned = (set: Readonly<Record<string, unknown>>): Record<string, unknown> => {
    const stripped: Record<string, unknown> = { ...set };
    for (const [key, value] of owned) {
      assertOwnedValue("update", set, key, value);
      delete stripped[key];
    }
    return stripped;
  };

  const targets = (
    target: IndexColumn | ReadonlyArray<IndexColumn>,
  ): IndexColumn | IndexColumn[] => (isList(target) ? [...target] : target);

  return {
    tenant,

    select: (where) =>
      new Select(
        executors.read.select().from(scope.table).where(conjoin(ownership, where)).$dynamic(),
      ),

    insert: (values) => {
      const rows = asList<Readonly<Record<string, unknown>>>(values).map((row) =>
        stamp("insert", row),
      );
      const builder = executors.write.insert(scope.table).values(rows).$dynamic();
      return {
        returning: () => builder.returning() as PromiseLike<Array<Row<T>>>,
        // oxlint-disable-next-line unicorn/no-thenable
        then: (onfulfilled, onrejected) => builder.then(onfulfilled, onrejected),
        onConflictDoNothing: (config) =>
          new Mutation<Row<T>>(
            builder.onConflictDoNothing(
              config === undefined
                ? undefined
                : {
                    ...(config.target === undefined ? {} : { target: targets(config.target) }),
                    ...(config.where === undefined ? {} : { where: config.where }),
                  },
            ),
          ),
        onConflictDoUpdate: (config) => {
          const guard = config.claimUnowned === true ? ownedOrUnowned : ownership;
          return new Mutation<Row<T>>(
            builder.onConflictDoUpdate({
              target: targets(config.target),
              // Stamping (rather than stripping) is what makes a claim take the row.
              set: stamp("update", stripOwned(config.set)),
              ...(config.targetWhere === undefined ? {} : { targetWhere: config.targetWhere }),
              setWhere: conjoin(guard, config.setWhere),
            }),
          );
        },
      };
    },

    update: (set, where) =>
      new Mutation(
        executors.write
          .update(scope.table)
          .set(stripOwned(set))
          .where(conjoin(ownership, where))
          .$dynamic(),
      ),

    delete: (where) =>
      new Mutation(executors.write.delete(scope.table).where(conjoin(ownership, where)).$dynamic()),
  };
};
