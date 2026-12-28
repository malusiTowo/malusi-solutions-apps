import { approves, freshApprovals, parseApprovals, type Approval } from "./approvals";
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
  readonly passed: boolean;
}

async function readApprovals(
  read: (file: string) => Promise<string | null>,
  file: string,
  side: string,
): Promise<readonly Approval[]> {
  const text = await read(file);
  return text === null ? [] : parseApprovals(text, `${file} (${side})`);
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

  const approvals = freshApprovals(
    await readApprovals((f) => source.readHead(f), approvalsFile, "head"),
    await readApprovals((f) => source.readBase(f), approvalsFile, "base"),
  );

  const breaking = reports.flatMap((report) =>
    report.changes
      .filter((change) => change.level === "BREAKING")
      .map((change): BreakingFinding => ({
        product: report.product,
        file: report.file,
        change,
        approval: approvals.find((a) => approves(a, report.product, change)) ?? null,
      })),
  );

  const used = new Set(breaking.flatMap((finding) => finding.approval ?? []));
  const passed =
    reports.every((report) => report.status !== "invalid") &&
    breaking.every((finding) => finding.approval !== null);

  return {
    reports,
    breaking,
    unusedApprovals: approvals.filter((approval) => !used.has(approval)),
    passed,
  };
}
