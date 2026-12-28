import { getTableColumns } from "drizzle-orm";
import { type PgColumn, type PgTable, text } from "drizzle-orm/pg-core";
import { type TenantKind, TenantKinds } from "./tenant";

/**
 * The tenant column convention.
 *
 * - A new tenant-owned table declares `tenantId: tenantColumn()` — a non-null
 *   `tenant_id text` — and indexes it as the leading column of its hot paths.
 * - A table holding data for more than one tenant kind also declares
 *   `tenantKind: tenantKindColumn()`, so a user id and an org id can never address
 *   the same row even if an identity provider ever reused one.
 * - An existing table that is already keyed by owner (Habitual's `user_id`) keeps
 *   its column and names it in `tenantScope(table, { column: "userId", ... })`.
 *
 * The column holds raw identity-provider ids (`user_…`, `org_…`), with no foreign
 * key: the identity provider, not this database, owns identity.
 */
export const tenantColumn = () => text("tenant_id").notNull();

export const tenantKindColumn = () => text("tenant_kind", { enum: TenantKinds }).notNull();

type ColumnsOf<T extends PgTable> = T["_"]["columns"];

/** Keys of `T` whose column stores a string, i.e. could hold a tenant id. */
export type TenantColumnOf<T extends PgTable> = {
  [K in keyof ColumnsOf<T>]: ColumnsOf<T>[K]["_"]["data"] extends string ? K : never;
}[keyof ColumnsOf<T>] &
  string;

/** Keys of `T` whose column can only hold a `TenantKind`. */
export type TenantKindColumnOf<T extends PgTable> = {
  [K in keyof ColumnsOf<T>]: ColumnsOf<T>[K]["_"]["data"] extends TenantKind
    ? string extends ColumnsOf<T>[K]["_"]["data"]
      ? never
      : K
    : never;
}[keyof ColumnsOf<T>] &
  string;

/**
 * A table declared tenant-owned, and how to find its owner. Built once per table
 * with `tenantScope` and handed to `scopedQuery`/`scopedTransaction`, which add the
 * predicate to every statement — call sites never write it.
 */
export interface TenantScope<
  T extends PgTable,
  K extends TenantColumnOf<T> = TenantColumnOf<T>,
  KK extends TenantKindColumnOf<T> | undefined = TenantKindColumnOf<T> | undefined,
> {
  readonly table: T;
  /** Property name (not SQL name) of the tenant column. */
  readonly column: K;
  /** Property name of the tenant-kind column, for tables shared across kinds. */
  readonly kindColumn: KK;
  /** Which tenants own rows here. Any other kind is refused before a query is built. */
  readonly kinds: ReadonlyArray<TenantKind>;
}

export interface TenantScopeOptions<K extends string, KK extends string | undefined = undefined> {
  readonly column: K;
  readonly kind: TenantKind | ReadonlyArray<TenantKind>;
  readonly kindColumn?: KK;
}

/**
 * Declare `table` tenant-owned. The column names are checked at the type level:
 * `column` must be a string column of `table`, and `kindColumn` one restricted to
 * the tenant kinds. Both are re-checked at runtime, since a scope with a wrong
 * column would otherwise fail open into an unfiltered statement.
 *
 *   export const habitScope = tenantScope(habits, { column: "userId", kind: "user" });
 *   export const invoiceScope = tenantScope(invoices, { column: "tenantId", kind: "org" });
 */
export const tenantScope = <
  T extends PgTable,
  K extends TenantColumnOf<T>,
  KK extends TenantKindColumnOf<T> | undefined = undefined,
>(
  table: T,
  options: TenantScopeOptions<K, KK>,
): TenantScope<T, K, KK> => {
  const columns = getTableColumns(table);
  const kinds: ReadonlyArray<TenantKind> =
    typeof options.kind === "string" ? [options.kind] : [...options.kind];

  if (!Object.hasOwn(columns, options.column)) {
    throw new Error(`tenantScope: table has no column "${options.column}"`);
  }
  if (options.kindColumn !== undefined && !Object.hasOwn(columns, options.kindColumn)) {
    throw new Error(`tenantScope: table has no column "${options.kindColumn}"`);
  }
  if (kinds.length === 0 || !kinds.every((kind) => TenantKinds.includes(kind))) {
    throw new Error("tenantScope: kind must name at least one tenant kind");
  }
  if (kinds.length > 1 && options.kindColumn === undefined) {
    // Without a kind column a user id and an org id would share one namespace.
    throw new Error("tenantScope: a table owned by more than one kind needs a kindColumn");
  }

  return {
    table,
    column: options.column,
    kindColumn: options.kindColumn as KK,
    kinds,
  };
};

/** Any scope, with its column names widened — what the runtime half works over. */
export interface AnyTenantScope {
  readonly table: PgTable;
  readonly column: string;
  readonly kindColumn: string | undefined;
  readonly kinds: ReadonlyArray<TenantKind>;
}

/** The drizzle column objects a scope names. Exists only after `tenantScope` checked them. */
export const scopeColumns = (
  scope: AnyTenantScope,
): { readonly tenant: PgColumn; readonly kind: PgColumn | undefined } => {
  const columns: Record<string, PgColumn> = getTableColumns(scope.table);
  const tenant = columns[scope.column];
  if (tenant === undefined) throw new Error(`tenant column "${scope.column}" missing`);
  return {
    tenant,
    kind: scope.kindColumn === undefined ? undefined : columns[scope.kindColumn],
  };
};
