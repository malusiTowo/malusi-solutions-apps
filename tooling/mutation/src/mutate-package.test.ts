import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { mutatePackage } from "./run";
import type { MutationTarget } from "./targets";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

// A test imports covered.ts; nothing imports untested.ts. The fixture's own
// vite.config.ts sets an env var its test requires.
const fixture: MutationTarget = {
  name: "untested-fixture",
  dir: "tooling/mutation/fixtures/untested",
  breakThreshold: null,
};

describe("mutatePackage (real Stryker run)", () => {
  // Mutating only files no test imports used to abort the run with "No tests were
  // executed" (Vitest `related` mode), and once that was off, report every mutant as
  // Survived because the dry run produced no coverage object at all. The run also
  // fails if the package's own Vitest config is not applied.
  it("reports mutants in a file no test imports as NoCoverage", { timeout: 300_000 }, async () => {
    const reportRoot = await mkdtemp(path.join(os.tmpdir(), "mutation-report-"));
    try {
      const summary = await mutatePackage({ repoRoot: REPO_ROOT, reportRoot }, fixture, [
        "src/untested.ts",
      ]);

      expect(summary.files.map((file) => file.file)).toEqual([
        "tooling/mutation/fixtures/untested/src/untested.ts",
      ]);
      expect(summary.metrics.noCoverage).toBeGreaterThan(0);
      expect(summary.metrics.survived).toBe(0);
      expect(summary.metrics.killed).toBe(0);
      expect(summary.metrics.timeout).toBe(0);
    } finally {
      await rm(reportRoot, { recursive: true, force: true });
    }
  });
});
