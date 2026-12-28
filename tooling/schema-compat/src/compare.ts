import { CriticalityLevel, diff, DiffRule, type Change, type Rule } from "@graphql-inspector/core";
import { buildSchema, validateSchema, type GraphQLSchema } from "graphql";
import { SchemaCompatError, type Level, type ProductReport, type SchemaChange } from "./types";

/** Synthetic change for a product schema that exists on the base but not the head. */
export const SCHEMA_DELETED = "SCHEMA_DELETED";
/**
 * Synthetic change for a base schema that cannot be parsed. Nothing can be compared,
 * so it is breaking (fail closed) but approvable, so a PR that repairs a broken base
 * is never locked out.
 */
export const BASE_SCHEMA_INVALID = "BASE_SCHEMA_INVALID";

export interface SchemaPair {
  readonly product: string;
  readonly file: string;
  /** SDL on the base branch, or `null` if the file does not exist there. */
  readonly base: string | null;
  /** SDL in the working tree, or `null` if the file does not exist there. */
  readonly head: string | null;
}

type Parsed =
  | { readonly ok: true; readonly schema: GraphQLSchema }
  | { readonly ok: false; readonly error: string };

/**
 * Build and fully validate an SDL document. Only `message` is surfaced, never
 * `GraphQLError.toString()`, which would echo source lines into the report.
 */
export function parseSchema(sdl: string): Parsed {
  let schema: GraphQLSchema;
  try {
    schema = buildSchema(sdl);
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : String(cause) };
  }
  const errors = validateSchema(schema);
  if (errors.length > 0) {
    return { ok: false, error: errors.map((e) => e.message).join("; ") };
  }
  return { ok: true, schema };
}

/**
 * Inspector's `safeUnreachable` downgrades breaking changes to types no root
 * operation can reach (no client can have queried them), but it also replaces the
 * message with "Unreachable from root", which hides what changed. Keep the original
 * message and move the explanation into `reason`. The rule maps changes 1:1; if a
 * future version stops doing so, its output is used unchanged.
 */
const safeUnreachable: Rule = async (input) => {
  const ruled = await DiffRule.safeUnreachable(input);
  if (ruled.length !== input.changes.length) return ruled;
  return ruled.map((change, index) => {
    const original = input.changes[index];
    if (original === undefined || change.message === original.message) return change;
    return {
      ...change,
      message: original.message,
      criticality: { ...change.criticality, reason: change.message },
    };
  });
};

const LEVELS: Readonly<Record<CriticalityLevel, Level>> = {
  [CriticalityLevel.Breaking]: "BREAKING",
  [CriticalityLevel.Dangerous]: "DANGEROUS",
  [CriticalityLevel.NonBreaking]: "NON_BREAKING",
};

function toSchemaChange(change: Change): SchemaChange {
  return {
    type: String(change.type),
    path: change.path ?? null,
    message: change.message,
    level: LEVELS[change.criticality.level],
    reason: change.criticality.reason ?? null,
  };
}

/** Diff one product's base and head schema. Never throws for bad SDL; reports it. */
export async function compareSchemas(pair: SchemaPair): Promise<ProductReport> {
  const { product, file, base, head } = pair;
  const report = (
    status: ProductReport["status"],
    changes: readonly SchemaChange[] = [],
    error: string | null = null,
  ): ProductReport => ({ product, file, status, changes, error });

  if (head === null) {
    if (base === null) {
      throw new SchemaCompatError(`${file} exists on neither side of the comparison`);
    }
    return report("deleted", [
      {
        type: SCHEMA_DELETED,
        path: null,
        message: `Schema '${file}' was deleted`,
        level: "BREAKING",
        reason: "Every operation an installed client sends to this product would fail.",
      },
    ]);
  }

  const parsedHead = parseSchema(head);
  if (!parsedHead.ok) return report("invalid", [], parsedHead.error);
  if (base === null) return report("new");

  const parsedBase = parseSchema(base);
  if (!parsedBase.ok) {
    return report("changed", [
      {
        type: BASE_SCHEMA_INVALID,
        path: null,
        message: `Base schema could not be parsed: ${parsedBase.error}`,
        level: "BREAKING",
        reason: "Nothing to compare against, so compatibility cannot be shown.",
      },
    ]);
  }

  const changes = (await diff(parsedBase.schema, parsedHead.schema, [safeUnreachable])).map(
    toSchemaChange,
  );
  return report(changes.length === 0 ? "unchanged" : "changed", changes);
}
