import {
  calculateMetrics,
  type FileUnderTestModel,
  type Metrics,
  type MetricsResult,
} from "mutation-testing-metrics";
import type { MutantStatus, MutationTestResult } from "mutation-testing-report-schema";

type UndetectedStatus = Extract<MutantStatus, "Survived" | "NoCoverage">;

export interface UndetectedMutant {
  readonly line: number;
  readonly column: number;
  readonly status: UndetectedStatus;
  readonly mutator: string;
  readonly replacement: string | undefined;
}

export interface FileSummary {
  readonly file: string;
  readonly metrics: Metrics;
  readonly undetected: readonly UndetectedMutant[];
}

export interface PackageSummary {
  readonly name: string;
  readonly metrics: Metrics;
  readonly files: readonly FileSummary[];
}

export type PackageOutcome =
  | { readonly kind: "mutated"; readonly summary: PackageSummary }
  | { readonly kind: "skipped"; readonly name: string }
  | { readonly kind: "failed"; readonly name: string };

/** A production source Stryker could not be made to select, so it was not mutated. */
export interface NotMutated {
  /** Repo-relative path. */
  readonly file: string;
  readonly reason: string;
}

/**
 * Mutants listed per package and per status before the summary defers to the HTML
 * report. Survived and NoCoverage are capped separately, so a file full of untested
 * code can never push the surviving mutants (the ones that point at weak tests) out.
 */
export const MAX_LISTED_MUTANTS = 50;

const MAX_REPLACEMENT_LENGTH = 120;

function isUndetected(status: MutantStatus): status is UndetectedStatus {
  return status === "Survived" || status === "NoCoverage";
}

function fileResults(
  result: MetricsResult<FileUnderTestModel, Metrics>,
): MetricsResult<FileUnderTestModel, Metrics>[] {
  return result.file ? [result] : result.childResults.flatMap(fileResults);
}

function summarizeFile(file: FileUnderTestModel, metrics: Metrics, prefix: string): FileSummary {
  const undetected = file.mutants.flatMap((mutant): UndetectedMutant[] =>
    isUndetected(mutant.status)
      ? [
          {
            line: mutant.location.start.line,
            column: mutant.location.start.column,
            status: mutant.status,
            mutator: mutant.mutatorName,
            replacement: mutant.replacement,
          },
        ]
      : [],
  );
  return {
    file: `${prefix}${file.name}`,
    metrics,
    undetected: undetected.toSorted((a, b) => a.line - b.line || a.column - b.column),
  };
}

/**
 * Per-file metrics for one package's Stryker JSON report. `prefix` is prepended to
 * the report's file names, which Stryker writes relative to the package directory.
 */
export function summarize(
  name: string,
  prefix: string,
  report: MutationTestResult,
): PackageSummary {
  const root = calculateMetrics(report.files);
  const files = fileResults(root)
    .flatMap(({ file, metrics }) => (file ? [summarizeFile(file, metrics, prefix)] : []))
    .toSorted((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { name, metrics: root.metrics, files };
}

/**
 * Makes report-derived text inert in GitHub-flavoured Markdown. Report content is
 * untrusted (file names and mutated source come from the PR), so anything outside a
 * small safe set becomes a numeric character reference, which Markdown renders as
 * literal text and never as syntax or HTML.
 */
export function escapeMarkdown(text: string): string {
  let escaped = "";
  for (const char of text.replace(/\s+/g, " ")) {
    escaped += /^[A-Za-z0-9 .,/:-]$/.test(char) ? char : `&#${char.codePointAt(0)};`;
  }
  return escaped;
}

function truncate(text: string, max: number): string {
  const chars = [...text];
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : text;
}

export function formatScore(score: number): string {
  return Number.isNaN(score) ? "n/a" : `${score.toFixed(2)}%`;
}

function row(cells: readonly (string | number)[]): string {
  return `| ${cells.join(" | ")} |`;
}

function packageRow(summary: PackageSummary): string {
  const m = summary.metrics;
  return row([
    escapeMarkdown(summary.name),
    formatScore(m.mutationScore),
    m.killed,
    m.timeout,
    m.survived,
    m.noCoverage,
    m.compileErrors,
    m.totalMutants,
  ]);
}

function fileTable(files: readonly FileSummary[]): string[] {
  return [
    row(["File", "Score", "Killed", "Survived", "No coverage", "Compile errors"]),
    row(["---", "---:", "---:", "---:", "---:", "---:"]),
    ...files.map(({ file, metrics: m }) =>
      row([
        escapeMarkdown(file),
        formatScore(m.mutationScore),
        m.killed,
        m.survived,
        m.noCoverage,
        m.compileErrors,
      ]),
    ),
  ];
}

const UNDETECTED_SECTIONS: readonly { status: UndetectedStatus; title: string }[] = [
  { status: "Survived", title: "Surviving mutants" },
  { status: "NoCoverage", title: "Uncovered mutants" },
];

function mutantSection(
  files: readonly FileSummary[],
  status: UndetectedStatus,
  title: string,
): string[] {
  const all = files.flatMap(({ file, undetected }) =>
    undetected.filter((mutant) => mutant.status === status).map((mutant) => ({ file, ...mutant })),
  );
  if (all.length === 0) {
    return [];
  }
  const listed = all.slice(0, MAX_LISTED_MUTANTS);
  const lines = [
    "",
    "<details>",
    `<summary>${title} (${all.length})</summary>`,
    "",
    row(["Location", "Mutator", "Replacement"]),
    row(["---", "---", "---"]),
    ...listed.map((m) =>
      row([
        escapeMarkdown(`${m.file}:${m.line}:${m.column}`),
        escapeMarkdown(m.mutator),
        m.replacement === undefined
          ? ""
          : `<code>${escapeMarkdown(truncate(m.replacement, MAX_REPLACEMENT_LENGTH))}</code>`,
      ]),
    ),
  ];
  if (all.length > listed.length) {
    lines.push("", `…and ${all.length - listed.length} more. See the HTML report artifact.`);
  }
  lines.push("", "</details>");
  return lines;
}

function undetectedSections(files: readonly FileSummary[]): string[] {
  const sections = UNDETECTED_SECTIONS.flatMap(({ status, title }) =>
    mutantSection(files, status, title),
  );
  return sections.length > 0 ? sections : ["", "No surviving or uncovered mutants."];
}

function outcomeRow(outcome: PackageOutcome): string {
  switch (outcome.kind) {
    case "mutated":
      return packageRow(outcome.summary);
    case "skipped":
      return row([escapeMarkdown(outcome.name), "Nothing to mutate", "", "", "", "", "", ""]);
    case "failed":
      return row([
        escapeMarkdown(outcome.name),
        "Stryker failed, see the job log",
        "",
        "",
        "",
        "",
        "",
        "",
      ]);
  }
}

function notMutatedSection(notMutated: readonly NotMutated[]): string[] {
  if (notMutated.length === 0) {
    return [];
  }
  return [
    "",
    "### Not mutated",
    "",
    "Stryker cannot select these files exactly, so they were left out rather than risk mutating the wrong files.",
    "",
    row(["File", "Reason"]),
    row(["---", "---"]),
    ...notMutated.map(({ file, reason }) => row([escapeMarkdown(file), escapeMarkdown(reason)])),
  ];
}

/** Markdown for the GitHub job summary. `scope` describes which files were mutated. */
export function renderSummary(
  outcomes: readonly PackageOutcome[],
  scope: string,
  notMutated: readonly NotMutated[] = [],
): string {
  const lines = [
    "## Mutation testing",
    "",
    escapeMarkdown(scope),
    "",
    row([
      "Package",
      "Score",
      "Killed",
      "Timeout",
      "Survived",
      "No coverage",
      "Compile errors",
      "Mutants",
    ]),
    row(["---", "---:", "---:", "---:", "---:", "---:", "---:", "---:"]),
    ...outcomes.map(outcomeRow),
    ...notMutatedSection(notMutated),
  ];
  for (const outcome of outcomes) {
    if (outcome.kind === "mutated") {
      const { summary } = outcome;
      lines.push(
        "",
        `### ${escapeMarkdown(summary.name)}`,
        "",
        ...fileTable(summary.files),
        ...undetectedSections(summary.files),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}
