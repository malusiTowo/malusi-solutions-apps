import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { Stryker } from "@stryker-mutator/core";
import type { MutationTestResult } from "mutation-testing-report-schema";
import { strykerOptions } from "./options";
import { summarize, type PackageOutcome, type PackageSummary } from "./summary";
import type { MutationTarget } from "./targets";

export interface MutateOptions {
  /** Absolute path the target's `dir` is relative to. */
  readonly repoRoot: string;
  /** Absolute directory each package's reports are written under, in `<basename(dir)>/`. */
  readonly reportRoot: string;
}

export type Mutate = (target: MutationTarget, files: readonly string[]) => Promise<PackageSummary>;

function parseReport(text: string, file: string): MutationTestResult {
  const report: unknown = JSON.parse(text);
  if (
    typeof report !== "object" ||
    report === null ||
    !("schemaVersion" in report) ||
    typeof report.schemaVersion !== "string" ||
    !("files" in report) ||
    typeof report.files !== "object" ||
    report.files === null
  ) {
    throw new Error(`${file} is not a mutation testing report.`);
  }
  return report as MutationTestResult;
}

/** Runs Stryker on `files` (package-relative) of one target and summarises its report. */
export async function mutatePackage(
  { repoRoot, reportRoot }: MutateOptions,
  target: MutationTarget,
  files: readonly string[],
): Promise<PackageSummary> {
  const reportDir = path.join(reportRoot, path.basename(target.dir));
  const reports = {
    html: path.join(reportDir, "mutation.html"),
    json: path.join(reportDir, "mutation.json"),
  };
  // A stale report from an earlier run must never be summarised as this run's.
  await rm(reportDir, { recursive: true, force: true });

  // Stryker resolves `mutate`, `tsconfigFile` and its sandbox against the working
  // directory, and has no option to set it.
  const previousDir = process.cwd();
  process.chdir(path.join(repoRoot, target.dir));
  try {
    await new Stryker(strykerOptions(target, files, reports)).runMutationTest();
  } finally {
    process.chdir(previousDir);
  }

  const report = parseReport(await readFile(reports.json, "utf8"), reports.json);
  return summarize(target.name, `${target.dir}/`, report);
}

/**
 * Mutates each target in turn. A package that crashes is recorded as failed and the
 * rest still run, so the summary always covers every package; callers must treat
 * any failed outcome as a failed run.
 */
export async function runTargets(
  selection: ReadonlyMap<MutationTarget, readonly string[]>,
  mutate: Mutate,
): Promise<PackageOutcome[]> {
  const outcomes: PackageOutcome[] = [];
  for (const [target, files] of selection) {
    if (files.length === 0) {
      console.log(`${target.name}: nothing to mutate.`);
      outcomes.push({ kind: "skipped", name: target.name });
      continue;
    }
    try {
      outcomes.push({ kind: "mutated", summary: await mutate(target, files) });
    } catch (error: unknown) {
      console.error(`${target.name}: mutation testing failed.`, error);
      outcomes.push({ kind: "failed", name: target.name });
    }
  }
  return outcomes;
}
