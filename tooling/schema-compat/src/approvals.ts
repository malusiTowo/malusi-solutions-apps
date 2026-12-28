import { SchemaCompatError, type SchemaChange } from "./types";

/** Repo-relative path of the committed allow-list for intentional breaking changes. */
export const APPROVALS_FILE = ".github/schema-breaking-approvals.json";

export interface Approval {
  /** Product directory name: `apps/<product>/core/schema.graphql`. */
  readonly product: string;
  /** The change `type` exactly as the check prints it, e.g. `FIELD_REMOVED`. */
  readonly type: string;
  /** The change `path` exactly as the check prints it. Omitted for changes without one. */
  readonly path?: string;
  /** Why breaking existing clients is acceptable, e.g. the migration plan. Trimmed. */
  readonly reason: string;
}

const CHANGE_TYPE = /^[A-Z][A-Z0-9_]*$/;
const FILE_KEYS: ReadonlySet<string> = new Set(["approvals"]);
const ENTRY_KEYS: ReadonlySet<string> = new Set(["product", "type", "path", "reason"]);

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownKeys(
  value: Readonly<Record<string, unknown>>,
  allowed: ReadonlySet<string>,
): string[] {
  return Object.keys(value).filter((key) => !allowed.has(key));
}

/** Strictly validate one entry, pushing every problem found onto `issues`. */
function parseEntry(entry: unknown, at: string, issues: string[]): Approval | null {
  if (!isRecord(entry)) {
    issues.push(`${at}: must be an object`);
    return null;
  }
  const extra = unknownKeys(entry, ENTRY_KEYS);
  const { product, type, path, reason } = entry;
  const productOk = typeof product === "string" && product !== "";
  const typeOk = typeof type === "string" && CHANGE_TYPE.test(type);
  const pathOk = path === undefined || (typeof path === "string" && path !== "");
  const reasonOk = typeof reason === "string" && reason.trim() !== "";

  for (const key of extra) {
    issues.push(`${at}.${key}: unknown key (expected product, type, path, reason)`);
  }
  if (!productOk) issues.push(`${at}.product: must be a non-empty string`);
  if (!typeOk) issues.push(`${at}.type: must be an upper-case change type such as FIELD_REMOVED`);
  if (!pathOk) issues.push(`${at}.path: must be a non-empty string when present`);
  if (!reasonOk) issues.push(`${at}.reason: must explain why the break is acceptable`);

  if (extra.length > 0 || !productOk || !typeOk || !pathOk || !reasonOk) return null;
  return { product, type, ...(path === undefined ? {} : { path }), reason: reason.trim() };
}

/**
 * Parse the allow-list. A malformed file is an error, never "no approvals": failing
 * open would let a typo silently disable the gate, and failing as "nothing approved"
 * would hide why. Unknown keys are rejected so a misspelt `path` cannot widen an
 * approval to every path.
 */
export function parseApprovals(text: string, label: string): readonly Approval[] {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    throw new SchemaCompatError(`${label} is not valid JSON: ${detail}`);
  }

  const issues: string[] = [];
  const approvals: Approval[] = [];
  if (!isRecord(json)) {
    issues.push('top level: must be an object like { "approvals": [] }');
  } else {
    for (const key of unknownKeys(json, FILE_KEYS)) {
      issues.push(`${key}: unknown key (expected approvals)`);
    }
    if (!Array.isArray(json["approvals"])) {
      issues.push("approvals: must be an array");
    } else {
      json["approvals"].forEach((entry: unknown, index) => {
        const approval = parseEntry(entry, `approvals[${index}]`, issues);
        if (approval !== null) approvals.push(approval);
      });
    }
  }

  if (issues.length > 0) {
    throw new SchemaCompatError(
      `${label} is malformed:\n${issues.map((i) => `  - ${i}`).join("\n")}`,
    );
  }
  return approvals;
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
