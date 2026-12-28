import {
  ChangeType,
  CriticalityLevel,
  diff,
  type Change,
  type Rule,
  type TypeOfChangeType,
} from "@graphql-inspector/core";
import { buildSchema, validateSchema, type GraphQLSchema } from "graphql";
import { reachableTypes } from "./reachability";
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

export const UNREACHABLE_REASON =
  "No root operation, directive or fragment type condition can reach this type, " +
  "so no client can have used it.";

/**
 * Downgrade breaking changes inside types no client can reach (see
 * `reachableTypes`). Replaces Inspector's `safeUnreachable`, which misses types
 * reachable through directive arguments, an object's interfaces and the unions it
 * belongs to, treats directive paths (`@cached`) as unreachable types, and
 * overwrites the change message.
 *
 * Fails closed: without a base schema, without a path, or when the path's first
 * segment is not a type that exists in the base schema, nothing is downgraded.
 */
const downgradeUnreachable: Rule = ({ changes, oldSchema }) => {
  if (oldSchema === null) return changes;
  const reachable = reachableTypes(oldSchema);
  return changes.map((change) => {
    if (change.criticality.level !== CriticalityLevel.Breaking) return change;
    const typeName = change.path?.split(".")[0] ?? "";
    if (typeName === "" || oldSchema.getType(typeName) == null || reachable.has(typeName)) {
      return change;
    }
    return {
      ...change,
      criticality: {
        ...change.criticality,
        level: CriticalityLevel.NonBreaking,
        reason: UNREACHABLE_REASON,
      },
    };
  });
};

function isChange<T extends TypeOfChangeType>(change: Change, type: T): change is Change<T> {
  return change.type === type;
}

/**
 * The coordinate a change is identified (and approved) by. Inspector puts the
 * parent's coordinate in `path` for a few change types and the distinguishing name
 * only in `meta`: removing two members from one union gives two changes with the
 * same path. Those get the member appended, so each change has its own coordinate.
 */
function coordinate(change: Change): string | null {
  if (isChange(change, ChangeType.UnionMemberRemoved)) {
    return `${change.meta.unionName}.${change.meta.removedUnionMemberTypeName}`;
  }
  if (isChange(change, ChangeType.UnionMemberAdded)) {
    return `${change.meta.unionName}.${change.meta.addedUnionMemberTypeName}`;
  }
  if (isChange(change, ChangeType.ObjectTypeInterfaceRemoved)) {
    return `${change.meta.objectTypeName}.${change.meta.removedInterfaceName}`;
  }
  if (isChange(change, ChangeType.ObjectTypeInterfaceAdded)) {
    return `${change.meta.objectTypeName}.${change.meta.addedInterfaceName}`;
  }
  if (isChange(change, ChangeType.DirectiveLocationRemoved)) {
    return `@${change.meta.directiveName}.${change.meta.removedDirectiveLocation}`;
  }
  if (isChange(change, ChangeType.DirectiveLocationAdded)) {
    return `@${change.meta.directiveName}.${change.meta.addedDirectiveLocation}`;
  }
  if (isChange(change, ChangeType.DirectiveArgumentAdded)) {
    return `@${change.meta.directiveName}.${change.meta.addedDirectiveArgumentName}`;
  }
  return change.path ?? null;
}

/**
 * Guarantee one change per (type, path), so one approval can never cover two
 * changes. `coordinate` handles every collision known from Inspector's change
 * constructors; anything left (a future change type, a repeated directive usage)
 * gets an ordinal suffix rather than sharing an identity.
 */
function disambiguate(changes: readonly SchemaChange[]): SchemaChange[] {
  const seen = new Map<string, number>();
  return changes.map((change) => {
    const key = JSON.stringify([change.type, change.path]);
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return change;
    return { ...change, path: `${change.path ?? ""}#${count}` };
  });
}

const LEVELS: Readonly<Record<CriticalityLevel, Level>> = {
  [CriticalityLevel.Breaking]: "BREAKING",
  [CriticalityLevel.Dangerous]: "DANGEROUS",
  [CriticalityLevel.NonBreaking]: "NON_BREAKING",
};

function toSchemaChange(change: Change): SchemaChange {
  return {
    type: String(change.type),
    path: coordinate(change),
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

  const changes = disambiguate(
    (await diff(parsedBase.schema, parsedHead.schema, [downgradeUnreachable])).map(toSchemaChange),
  );
  return report(changes.length === 0 ? "unchanged" : "changed", changes);
}
