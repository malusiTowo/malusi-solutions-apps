import { oneLine } from "./text";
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
    issues.push(`${at}.${JSON.stringify(key)}: unknown key (expected product, type, path, reason)`);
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
    throw new SchemaCompatError(`${label} is not valid JSON: ${oneLine(detail)}`);
  }

  // JSON.parse keeps the last of two equal keys, so `"path"` given twice would
  // approve whichever path a reviewer did not read.
  const issues: string[] = duplicateKeys(text);
  const approvals: Approval[] = [];
  if (!isRecord(json)) {
    issues.push('top level: must be an object like { "approvals": [] }');
  } else {
    for (const key of unknownKeys(json, FILE_KEYS)) {
      issues.push(`${JSON.stringify(key)}: unknown key (expected approvals)`);
    }
    if (!Array.isArray(json["approvals"])) {
      issues.push("approvals: must be an array");
    } else {
      // Two entries for one target are legitimate once (the merged original and a
      // re-approval with a new reason); whether they are ambiguous depends on the
      // base, so `freshApprovals` checks that. An exact copy is never meaningful.
      const firstIndex = new Map<string, number>();
      json["approvals"].forEach((entry: unknown, index) => {
        const approval = parseEntry(entry, `approvals[${index}]`, issues);
        if (approval === null) return;
        const key = approvalKey(approval);
        const first = firstIndex.get(key);
        if (first === undefined) {
          firstIndex.set(key, index);
          approvals.push(approval);
        } else {
          issues.push(`approvals[${index}]: exact copy of approvals[${first}]`);
        }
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

/** Every key repeated within one object of an already-valid JSON document. */
function duplicateKeys(text: string): string[] {
  const issues: string[] = [];
  const objects: (Set<string> | null)[] = [];
  let line = 1;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "\n") line++;
    else if (char === "{") objects.push(new Set());
    else if (char === "[") objects.push(null);
    else if (char === "}" || char === "]") objects.pop();
    else if (char === '"') {
      let end = i + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      let next = end + 1;
      while (/[ \t\r\n]/.test(text[next] ?? "")) next++;
      const keys = objects.at(-1);
      if (text[next] === ":" && keys != null) {
        const key = String(JSON.parse(text.slice(i, end + 1)));
        if (keys.has(key)) issues.push(`line ${line}: duplicate key ${JSON.stringify(key)}`);
        keys.add(key);
      }
      i = end;
    }
  }
  return issues;
}

/** What an approval targets. At most one entry per target is allowed. */
function targetKey(approval: Approval): string {
  return JSON.stringify([approval.product, approval.type, approval.path ?? null]);
}

function approvalKey(approval: Approval): string {
  return JSON.stringify([approval.product, approval.type, approval.path ?? null, approval.reason]);
}

/**
 * The approvals file on the base side. It is read leniently: a file that is
 * malformed there must not block every PR, including the one that repairs it.
 */
export type BaseApprovals =
  | { readonly valid: true; readonly approvals: readonly Approval[] }
  | {
      readonly valid: false;
      readonly error: string;
      /** Every string literal in the file, for `freshApprovals`' conservative fallback. */
      readonly strings: ReadonlySet<string>;
    };

export function readBaseApprovals(text: string | null, label: string): BaseApprovals {
  if (text === null) return { valid: true, approvals: [] };
  try {
    return { valid: true, approvals: parseApprovals(text, label) };
  } catch (cause) {
    if (!(cause instanceof SchemaCompatError)) throw cause;
    return { valid: false, error: cause.message, strings: stringLiterals(text) };
  }
}

/**
 * Every string literal that could start at any `"` in `text`. In a malformed file
 * a stray quote shifts how quotes pair up, so a literal is read from every quote
 * position rather than left to right. Over-collecting is the safe direction: it can
 * only make `freshApprovals` treat more entries as stale.
 */
function stringLiterals(text: string): ReadonlySet<string> {
  const literal = /"(?:[^"\\\r\n]|\\.)*"/y;
  const strings = new Set<string>();
  for (let start = text.indexOf('"'); start !== -1; start = text.indexOf('"', start + 1)) {
    literal.lastIndex = start;
    const match = literal.exec(text)?.[0];
    if (match === undefined) continue;
    let value: string;
    try {
      value = String(JSON.parse(match));
    } catch {
      value = match.slice(1, -1);
    }
    strings.add(value);
    strings.add(value.trim());
  }
  return strings;
}

/**
 * Approvals added by this PR: entries in the head file that are not in the base
 * file. Entries already merged are history, not consent for the next PR, so an
 * approval for a change that is reintroduced later is added again next to the old
 * entry, with a reason that differs from the old one. Two *added* entries for the
 * same target would be ambiguous (and could approve two changes), so that throws.
 *
 * When the base file is malformed its entries cannot be read reliably, so an entry
 * counts as stale if every one of its values appears as a string anywhere in the
 * base file. That can only mistake a fresh approval for a stale one (fix: reword
 * the reason), never the reverse.
 */
export function freshApprovals(
  head: readonly Approval[],
  base: BaseApprovals,
  label: string,
): readonly Approval[] {
  const isStale = staleness(base);
  const fresh = head.filter((approval) => !isStale(approval));
  const targets = new Set<string>();
  for (const approval of fresh) {
    const target = targetKey(approval);
    if (targets.has(target)) {
      const path = approval.path === undefined ? "" : ` ${approval.path}`;
      throw new SchemaCompatError(
        `${label} adds more than one approval for ${approval.product} ` +
          `${approval.type}${path} in this PR. One entry approves one change; keep one.`,
      );
    }
    targets.add(target);
  }
  return fresh;
}

function staleness(base: BaseApprovals): (approval: Approval) => boolean {
  if (!base.valid) {
    const { strings } = base;
    return (approval) =>
      [approval.product, approval.type, approval.path, approval.reason].every(
        (value) => value === undefined || strings.has(value),
      );
  }
  const merged = new Set(base.approvals.map(approvalKey));
  return (approval) => merged.has(approvalKey(approval));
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
