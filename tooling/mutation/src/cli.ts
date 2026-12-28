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
 * Exits non-zero when Stryker cannot run for any package (after still running and
 * summarising the others), or when a package scores below its `breakThreshold`
 * (every threshold is `null` during the baseline, so never).
 */
import { appendFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { changedFiles, listFiles } from "./git";
import { mutatePackage, runTargets } from "./run";
import { escapeWorkflowCommandData } from "./github";
import { selectSources, touchesHarness } from "./sources";
import { renderSummary } from "./summary";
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

  const selection = selectSources(repoPaths, targets);
  const notMutated = [...selection].flatMap(([target, { unaddressable }]) =>
    unaddressable.map(({ file, reason }) => ({ file: `${target.dir}/${file}`, reason })),
  );
  for (const { file, reason } of notMutated) {
    console.log(`::warning title=Not mutated::${escapeWorkflowCommandData(`${file} ${reason}.`)}`);
  }

  const reportRoot = path.join(REPO_ROOT, "reports", "mutation");
  const outcomes = await runTargets(
    new Map([...selection].map(([target, { files }]) => [target, files])),
    (target, files) => mutatePackage({ repoRoot: REPO_ROOT, reportRoot }, target, files),
  );

  if (outcomes.every((outcome) => outcome.kind === "skipped")) {
    console.log("Nothing to mutate in the target packages.");
  }

  // Written before reporting failure, so the packages that did finish still show up.
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) {
    await appendFile(summaryFile, renderSummary(outcomes, scope, notMutated));
  }

  if (outcomes.some((outcome) => outcome.kind === "failed")) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
