export interface MutationTarget {
  /** Workspace package name, as accepted by `--package`. */
  readonly name: string;
  /** Package directory, relative to the repo root, in POSIX form. */
  readonly dir: string;
  /**
   * Mutation score (0–100) below which the run fails. `null` reports without ever
   * failing, which is the baseline-period setting.
   */
  readonly breakThreshold: number | null;
}

/**
 * Repo-relative paths of the mutation harness itself. A change to any of them can
 * alter every result, so a `--since` run that touches one mutates all sources.
 */
export const HARNESS_PATHS: readonly string[] = [
  "tooling/mutation/",
  ".github/workflows/mutation.yml",
];

export const TARGETS: readonly MutationTarget[] = [
  { name: "@repo/api", dir: "packages/api", breakThreshold: null },
  { name: "@repo/sms", dir: "packages/sms", breakThreshold: null },
];
