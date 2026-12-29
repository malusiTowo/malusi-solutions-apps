export const Levels = ["BREAKING", "DANGEROUS", "NON_BREAKING"] as const;
export type Level = (typeof Levels)[number];

/** One difference between the base and head schema of a product. */
export interface SchemaChange {
  /** Inspector's `ChangeType`, or one of the synthetic types in `compare.ts`. */
  readonly type: string;
  /** Dotted schema coordinate (`Query.habits`, `Query.smsMessage.messageId`), if any. */
  readonly path: string | null;
  readonly message: string;
  readonly level: Level;
  /** Why the change has its level, when Inspector or a rule explains it. */
  readonly reason: string | null;
}

/**
 * - `new`: no schema on the base branch, so there is nothing to break.
 * - `deleted`: the schema is gone from the head; reported as one breaking change.
 * - `unchanged` / `changed`: both sides parsed and were diffed.
 * - `invalid`: the head schema does not parse or validate, so it cannot be compared.
 */
export type ProductStatus = "new" | "deleted" | "unchanged" | "changed" | "invalid";

export interface ProductReport {
  readonly product: string;
  /** Repo-relative path, e.g. `apps/habitual/core/schema.graphql`. */
  readonly file: string;
  readonly status: ProductStatus;
  readonly changes: readonly SchemaChange[];
  /** Set only when `status` is `invalid`. */
  readonly error: string | null;
}

export class SchemaCompatError extends Error {
  override readonly name = "SchemaCompatError";
}
