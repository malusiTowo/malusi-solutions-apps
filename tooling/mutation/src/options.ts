import { fileURLToPath } from "node:url";
import type { PartialStrykerOptions } from "@stryker-mutator/api/core";
import { toMutatePattern } from "./sources";
import type { MutationTarget } from "./targets";

/**
 * Options read by the Vitest runner plugin. Its generated option types are not in
 * the package's `exports`, so the subset used here is declared locally.
 */
interface PluginOptions {
  readonly vitest: { readonly configFile: string; readonly related: boolean };
}

export type MutationOptions = PartialStrykerOptions & PluginOptions;

export interface ReportFiles {
  readonly html: string;
  readonly json: string;
}

const VITEST_CONFIG = fileURLToPath(new URL("../vitest.stryker.config.ts", import.meta.url));

/**
 * Stryker options for one target. Stryker resolves relative paths against the working
 * directory, so the run must start in the target's directory; report paths are
 * absolute so every package's reports land in one place.
 */
export function strykerOptions(
  target: MutationTarget,
  files: readonly string[],
  reports: ReportFiles,
): MutationOptions {
  return {
    testRunner: "vitest",
    checkers: ["typescript"],
    plugins: ["@stryker-mutator/vitest-runner", "@stryker-mutator/typescript-checker"],
    tsconfigFile: "tsconfig.json",
    mutate: files.map(toMutatePattern),
    reporters: ["clear-text", "progress", "html", "json"],
    htmlReporter: { fileName: reports.html },
    jsonReporter: { fileName: reports.json },
    thresholds: { high: 80, low: 60, break: target.breakThreshold },
    // `related` would narrow the dry run to tests that import a mutated file, and
    // Stryker aborts with "No tests were executed" when the run is all untested files.
    // Running every test lets those mutants be reported as NoCoverage instead.
    vitest: { configFile: VITEST_CONFIG, related: false },
  };
}
