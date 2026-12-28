import { approvalTemplate, type Approval } from "./approvals";
import type { BreakingFinding, CheckResult } from "./check";
import { oneLine } from "./text";
import { Levels, type Level, type ProductReport } from "./types";

/**
 * Make arbitrary text inert inside a GitHub-flavoured markdown table cell. Schema
 * messages embed names and descriptions from the PR, so they must never open a
 * link, an HTML tag, a code span or a new table row.
 */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\\`*_{}[\]()#+\-.!|~:]/g, "\\$&");
}

/** A code fence longer than any backtick run inside `content`, so it cannot be closed early. */
export function codeFence(content: string): string {
  return "`".repeat(Math.max(3, longestBacktickRun(content) + 1));
}

function longestBacktickRun(text: string): number {
  return Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
}

/**
 * Inline code for prose (not table cells, where a `|` would still split the row).
 * Backslash escapes are literal inside a code span, so the delimiter is lengthened
 * instead, padded when the content itself starts or ends with a backtick.
 */
export function codeSpan(text: string): string {
  const flat = text.replace(/\r\n|[\r\n\u0085\u2028\u2029]/g, " ");
  const fence = "`".repeat(longestBacktickRun(flat) + 1);
  const pad = flat.startsWith("`") || flat.endsWith("`") ? " " : "";
  return `${fence}${pad}${flat}${pad}${fence}`;
}

function codeBlock(language: string, content: string): string {
  const fence = codeFence(content);
  return `${fence}${language}\n${content}\n${fence}`;
}

const LEVEL_LABEL: Readonly<Record<Level, string>> = {
  BREAKING: "Breaking",
  DANGEROUS: "Dangerous",
  NON_BREAKING: "Non-breaking",
};

function count(report: ProductReport, level: Level): number {
  return report.changes.filter((change) => change.level === level).length;
}

function row(cells: readonly string[]): string {
  return `| ${cells.join(" | ")} |`;
}

function table(header: readonly string[], rows: readonly (readonly string[])[]): string[] {
  return [row(header), row(header.map(() => "---")), ...rows.map(row)];
}

function statusLabel(report: ProductReport): string {
  switch (report.status) {
    case "new":
      return "New (not on base)";
    case "deleted":
      return "Deleted";
    case "unchanged":
      return "Unchanged";
    case "changed":
      return "Changed";
    case "invalid":
      return "Invalid schema";
  }
}

function approvalJson(approvals: readonly Approval[]): string {
  return JSON.stringify(approvals, null, 2);
}

function unapproved(result: CheckResult): readonly BreakingFinding[] {
  return result.breaking.filter((finding) => finding.approval === null);
}

export interface SummaryOptions {
  readonly baseRef: string;
  /** The merge base of `HEAD` and `baseRef` that was actually compared against. */
  readonly baseCommit: string;
  readonly approvalsFile: string;
}

/** The job summary: every change in every product, plus how to approve breaks. */
export function renderMarkdown(result: CheckResult, options: SummaryOptions): string {
  const e = escapeMarkdown;
  const lines: string[] = [
    "## GraphQL schema compatibility",
    "",
    `Compared against ${codeSpan(options.baseCommit.slice(0, 12))}, the merge base with ` +
      `${codeSpan(options.baseRef)}. **${result.passed ? "Passed" : "Failed"}.**`,
    "",
  ];

  if (result.warnings.length > 0) {
    lines.push("### Warnings", "", ...result.warnings.map((w) => `- ${e(w)}`), "");
  }

  if (result.reports.length === 0) {
    lines.push("No product schemas found (`apps/*/core/schema.graphql`).");
    return `${lines.join("\n")}\n`;
  }

  lines.push(
    ...table(
      ["Product", "Schema", "Status", ...Levels.map((level) => LEVEL_LABEL[level])],
      result.reports.map((report) => [
        e(report.product),
        e(report.file),
        statusLabel(report),
        ...Levels.map((level) => String(count(report, level))),
      ]),
    ),
    "",
  );

  const invalid = result.reports.filter((report) => report.status === "invalid");
  if (invalid.length > 0) {
    lines.push(
      "### Invalid schemas",
      "",
      "These cannot be compared and are not approvable. Fix the schema and re-run `pnpm codegen`.",
      "",
      ...table(
        ["Product", "Error"],
        invalid.map((report) => [e(report.product), e(report.error ?? "")]),
      ),
      "",
    );
  }

  const pending = unapproved(result);
  if (pending.length > 0) {
    lines.push(
      "### Unapproved breaking changes",
      "",
      ...table(
        ["Product", "Type", "Path", "Change"],
        pending.map(({ product, change }) => [
          e(product),
          e(change.type),
          e(change.path ?? ""),
          e(change.message),
        ]),
      ),
      "",
      'Prefer a backward-compatible change (see "GraphQL compatibility" in `CLAUDE.md`). ' +
        `If the break is intended, add these entries to ${codeSpan(options.approvalsFile)}, ` +
        "fill in each `reason`, and get the PR reviewed:",
      "",
      codeBlock(
        "json",
        approvalJson(pending.map(({ product, change }) => approvalTemplate(product, change))),
      ),
      "",
    );
  }

  const approved = result.breaking.filter((finding) => finding.approval !== null);
  if (approved.length > 0) {
    lines.push(
      "### Approved breaking changes",
      "",
      ...table(
        ["Product", "Type", "Path", "Change", "Reason"],
        approved.map(({ product, change, approval }) => [
          e(product),
          e(change.type),
          e(change.path ?? ""),
          e(change.message),
          e(approval?.reason ?? ""),
        ]),
      ),
      "",
    );
  }

  if (result.unusedApprovals.length > 0) {
    lines.push(
      "### Unused approvals",
      "",
      "Added in this PR but matching no breaking change. Check `product`, `type` and `path` " +
        "against the change list.",
      "",
      codeBlock("json", approvalJson(result.unusedApprovals)),
      "",
    );
  }

  const changed = result.reports.filter((report) => report.changes.length > 0);
  if (changed.length > 0) {
    lines.push("### All changes", "");
    for (const report of changed) {
      lines.push(
        `#### ${e(report.product)}`,
        "",
        ...table(
          ["Level", "Type", "Path", "Change", "Note"],
          report.changes.map((change) => [
            LEVEL_LABEL[change.level],
            e(change.type),
            e(change.path ?? ""),
            e(change.message),
            e(change.reason ?? ""),
          ]),
        ),
        "",
      );
    }
  }

  return `${lines.join("\n")}\n`;
}

/**
 * Plain-text report for the job log and local runs. Every line starts with fixed
 * text and every interpolated value goes through `oneLine`, so nothing taken from
 * the PR can begin a line (and so act as a workflow command).
 */
export function renderText(result: CheckResult): string {
  const lines: string[] = [];
  for (const report of result.reports) {
    lines.push(
      `Product ${oneLine(report.product)} (${oneLine(report.file)}): ${statusLabel(report)}`,
    );
    if (report.error !== null) lines.push(`  error: ${oneLine(report.error)}`);
    for (const change of report.changes) {
      const approved = result.breaking.some((f) => f.change === change && f.approval !== null);
      const tag = change.level === "BREAKING" && approved ? "BREAKING (approved)" : change.level;
      const path = change.path === null ? "" : ` ${oneLine(change.path)}`;
      lines.push(`  [${tag}] ${oneLine(change.type)}${path}`);
      lines.push(`      ${oneLine(change.message)}`);
    }
  }
  if (result.reports.length === 0) lines.push("No product schemas found.");
  for (const approval of result.unusedApprovals) {
    lines.push(`warning: unused approval ${JSON.stringify(approval)}`);
  }
  for (const warning of result.warnings) lines.push(`warning: ${oneLine(warning)}`);
  lines.push(result.passed ? "Schema compatibility: passed" : "Schema compatibility: failed");
  return `${lines.join("\n")}\n`;
}

function escapeData(text: string): string {
  return text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

function escapeProperty(text: string): string {
  return escapeData(text).replace(/:/g, "%3A").replace(/,/g, "%2C");
}

/**
 * GitHub workflow commands that annotate each failure on the schema file. Escaped
 * per the workflow-command spec so a message cannot inject a second command.
 */
export function renderAnnotations(result: CheckResult): string[] {
  const invalid = result.reports
    .filter((report) => report.status === "invalid")
    .map(
      (report) =>
        `::error file=${escapeProperty(report.file)},title=${escapeProperty("Invalid GraphQL schema")}::${escapeData(report.error ?? "")}`,
    );
  const breaking = unapproved(result).map(({ file, change }) => {
    const title = `Unapproved breaking change (${change.type})`;
    return `::error file=${escapeProperty(file)},title=${escapeProperty(title)}::${escapeData(change.message)}`;
  });
  const unused = result.unusedApprovals.map(
    (approval) =>
      `::warning title=${escapeProperty("Unused schema approval")}::${escapeData(JSON.stringify(approval))}`,
  );
  const warnings = result.warnings.map(
    (warning) =>
      `::warning title=${escapeProperty("Schema compatibility")}::${escapeData(warning)}`,
  );
  return [...invalid, ...breaking, ...unused, ...warnings];
}
