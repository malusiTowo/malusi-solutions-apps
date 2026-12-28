import {
  approves,
  freshApprovals,
  parseApprovals,
  readBaseApprovals,
  type Approval,
} from "./approvals";
import { compareSchemas } from "./compare";
import type { ProductReport, SchemaChange } from "./types";

const SCHEMA_PATH = /^apps\/([^/]+)\/core\/schema\.graphql$/;

/** The product name for a product schema path, or `null` for any other path. */
export function productOf(file: string): string | null {
  return SCHEMA_PATH.exec(file)?.[1] ?? null;
}

/** Where the two sides of the comparison come from. Paths are repo-relative. */
export interface SchemaSource {
  /** Every file under `apps/` on the base side. */
  listBase(): Promise<readonly string[]>;
  /** Every product schema on the head side. */
  listHead(): Promise<readonly string[]>;
  /** File contents on the base side, or `null` if absent. */
  readBase(file: string): Promise<string | null>;
  /** File contents on the head side, or `null` if absent. */
  readHead(file: string): Promise<string | null>;
}

export interface BreakingFinding {
  readonly product: string;
  readonly file: string;
  readonly change: SchemaChange;
  /** The fresh approval covering this change, or `null` if it is unapproved. */
  readonly approval: Approval | null;
}

export interface CheckResult {
  /** One per product schema on either side, sorted by path. */
  readonly reports: readonly ProductReport[];
  /** Every breaking change across all products, approved or not. */
  readonly breaking: readonly BreakingFinding[];
  /** Approvals added by this PR that match no breaking change (likely a typo). */
  readonly unusedApprovals: readonly Approval[];
  /** Problems that do not fail the check, e.g. a malformed approvals file on the base. */
  readonly warnings: readonly string[];
  readonly passed: boolean;
}

/**
 * Pair breaking changes with approvals one-to-one: an approval is spent on the
 * first change it matches and can never cover a second one.
 */
function matchApprovals(
  reports: readonly ProductReport[],
  approvals: readonly Approval[],
): BreakingFinding[] {
  const spent = new Set<Approval>();
  return reports.flatMap((report) =>
    report.changes
      .filter((change) => change.level === "BREAKING")
      .map((change): BreakingFinding => {
        const approval =
          approvals.find((a) => !spent.has(a) && approves(a, report.product, change)) ?? null;
        if (approval !== null) spent.add(approval);
        return { product: report.product, file: report.file, change, approval };
      }),
  );
}

export async function runCheck(source: SchemaSource, approvalsFile: string): Promise<CheckResult> {
  const [baseFiles, headFiles] = await Promise.all([source.listBase(), source.listHead()]);
  const files = [...new Set([...baseFiles, ...headFiles])]
    .filter((file) => productOf(file) !== null)
    .toSorted();

  const reports = await Promise.all(
    files.map(async (file) => {
      const [base, head] = await Promise.all([source.readBase(file), source.readHead(file)]);
      return compareSchemas({ product: productOf(file) ?? file, file, base, head });
    }),
  );

  // The head file is strict: a malformed head file throws and fails the run. The
  // base file is lenient, so a broken file on the base cannot block its own repair;
  // `freshApprovals` then errs towards treating head entries as stale.
  const headText = await source.readHead(approvalsFile);
  const headApprovals =
    headText === null ? [] : parseApprovals(headText, `${approvalsFile} (head)`);
  const base = readBaseApprovals(await source.readBase(approvalsFile), `${approvalsFile} (base)`);
  const approvals = freshApprovals(headApprovals, base, `${approvalsFile} (head)`);

  const breaking = matchApprovals(reports, approvals);
  const used = new Set(breaking.flatMap((finding) => finding.approval ?? []));
  const passed =
    reports.every((report) => report.status !== "invalid") &&
    breaking.every((finding) => finding.approval !== null);

  return {
    reports,
    breaking,
    unusedApprovals: approvals.filter((approval) => !used.has(approval)),
    warnings: base.valid
      ? []
      : [
          `${base.error}\nIgnored on the base side; head entries whose values all appear in it count as already merged.`,
        ],
    passed,
  };
}
