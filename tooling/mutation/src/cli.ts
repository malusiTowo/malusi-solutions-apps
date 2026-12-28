/**
 * `pnpm test:mutation [--since <rev>] [--package <name>]...`
 *
 * Runs StrykerJS on the production sources of each target package (targets.ts), one
 * package at a time. With `--since`, only files changed on HEAD since it diverged
 * from <rev> are mutated, and a package with no such files is skipped, unless the
 * harness itself changed (HARNESS_PATHS), which mutates everything. Reports go to
 * reports/mutation/<dir>/; on GitHub Actions a summary is appended to the job
 * summary.
 *
 * Exits non-zero when Stryker cannot run, or when a package scores below its
 * `breakThreshold` (every threshold is `null` during the baseline, so never).
 */
import { appendFile, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { Stryker } from "@stryker-mutator/core";
import type { MutationTestResult } from "mutation-testing-report-schema";
import { changedFiles, listFiles } from "./git";
import { strykerOptions } from "./options";
import { selectSources, touchesHarness } from "./sources";
import { renderSummary, summarize, type PackageOutcome, type PackageSummary } from "./summary";
import { HARNESS_PATHS, TARGETS, type MutationTarget } from "./targets";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function selectTargets(names: readonly string[] | undefined): readonly MutationTarget[] {
  if (names === undefined) {
    return TARGETS;
  }
  const unknown = names.filter((name) => !TARGETS.some((target) => target.name === name));
  if (unknown.length > 0) {
    const known = TARGETS.map((target) => target.name).join(", ");
    throw new Error(`Unknown package(s): ${unknown.join(", ")}. Expected one of: ${known}`);
  }
  return TARGETS.filter((target) => names.includes(target.name));
}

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

async function mutate(target: MutationTarget, files: readonly string[]): Promise<PackageSummary> {
  const reportDir = path.join(REPO_ROOT, "reports", "mutation", path.basename(target.dir));
  const reports = {
    html: path.join(reportDir, "mutation.html"),
    json: path.join(reportDir, "mutation.json"),
  };
  // A stale report from an earlier run must never be summarised as this run's.
  await rm(reportDir, { recursive: true, force: true });

  const previousDir = process.cwd();
  process.chdir(path.join(REPO_ROOT, target.dir));
  try {
    await new Stryker(strykerOptions(target, files, reports)).runMutationTest();
  } finally {
    process.chdir(previousDir);
  }

  const report = parseReport(await readFile(reports.json, "utf8"), reports.json);
  return summarize(target.name, `${target.dir}/`, report);
}

interface Scope {
  /** Repo-relative paths to choose production sources from. */
  readonly repoPaths: readonly string[];
  /** One sentence describing what was mutated and why. */
  readonly scope: string;
}

async function resolveScope(
  since: string | undefined,
  targets: readonly MutationTarget[],
): Promise<Scope> {
  const allSources = () =>
    listFiles(
      REPO_ROOT,
      targets.map((target) => target.dir),
    );
  if (since === undefined) {
    return { repoPaths: await allSources(), scope: "Mutated every production source file." };
  }
  const changed = await changedFiles(REPO_ROOT, since);
  if (touchesHarness(changed, HARNESS_PATHS)) {
    return {
      repoPaths: await allSources(),
      scope: `The mutation harness changed since ${since}, so every production source file was mutated.`,
    };
  }
  return { repoPaths: changed, scope: `Mutated production source files changed since ${since}.` };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      since: { type: "string" },
      package: { type: "string", multiple: true },
    },
    strict: true,
    allowPositionals: false,
  });

  const targets = selectTargets(values.package);
  const { repoPaths, scope } = await resolveScope(values.since, targets);
  console.log(scope);

  const outcomes: PackageOutcome[] = [];
  for (const [target, files] of selectSources(repoPaths, targets)) {
    if (files.length === 0) {
      console.log(`${target.name}: nothing to mutate.`);
      outcomes.push({ kind: "skipped", name: target.name });
    } else {
      outcomes.push({ kind: "mutated", summary: await mutate(target, files) });
    }
  }

  if (outcomes.every((outcome) => outcome.kind === "skipped")) {
    console.log("Nothing to mutate in the target packages.");
  }

  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) {
    await appendFile(summaryFile, renderSummary(outcomes, scope));
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
