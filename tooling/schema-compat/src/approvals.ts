import { z } from "zod";
import { SchemaCompatError, type SchemaChange } from "./types";

/** Repo-relative path of the committed allow-list for intentional breaking changes. */
export const APPROVALS_FILE = ".github/schema-breaking-approvals.json";

const Approval = z.strictObject({
  /** Product directory name: `apps/<product>/core/schema.graphql`. */
  product: z.string().min(1),
  /** The change `type` exactly as the check prints it, e.g. `FIELD_REMOVED`. */
  type: z.string().regex(/^[A-Z][A-Z0-9_]*$/, "must be an upper-case change type"),
  /** The change `path` exactly as the check prints it. Omit for changes without one. */
  path: z.string().min(1).optional(),
  /** Why breaking existing clients is acceptable, e.g. the migration plan. */
  reason: z.string().trim().min(1, "must explain why the break is acceptable"),
});
export type Approval = z.infer<typeof Approval>;

const ApprovalsFile = z.strictObject({ approvals: z.array(Approval) });

/**
 * Parse the allow-list. A malformed file is an error, never "no approvals": failing
 * open would let a typo silently disable the gate, and failing as "nothing approved"
 * would hide why.
 */
export function parseApprovals(text: string, label: string): readonly Approval[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new SchemaCompatError(`${label} is not valid JSON: ${detail}`);
  }
  const parsed = ApprovalsFile.safeParse(json);
  if (!parsed.success) {
    throw new SchemaCompatError(`${label} is malformed:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data.approvals;
}

function approvalKey(approval: Approval): string {
  return JSON.stringify([approval.product, approval.type, approval.path ?? null, approval.reason]);
}

/**
 * Approvals added by this PR: entries in the head file that are not in the base
 * file. Entries already merged are history, not consent for the next PR, so an
 * approval for a change that is reintroduced later has to be added again (with a
 * reason that differs from the old one).
 */
export function freshApprovals(
  head: readonly Approval[],
  base: readonly Approval[],
): readonly Approval[] {
  const merged = new Set(base.map(approvalKey));
  const seen = new Set<string>();
  return head.filter((approval) => {
    const key = approvalKey(approval);
    if (merged.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Exact, case-sensitive match on product, change type and path. */
export function approves(approval: Approval, product: string, change: SchemaChange): boolean {
  return (
    approval.product === product &&
    approval.type === change.type &&
    (approval.path ?? null) === change.path
  );
}

/**
 * The entry that approves `change`. The reason is left empty, which the file
 * schema rejects, so a template pasted in unedited fails instead of approving.
 */
export function approvalTemplate(product: string, change: SchemaChange): Approval {
  return {
    product,
    type: change.type,
    ...(change.path === null ? {} : { path: change.path }),
    reason: "",
  };
}
