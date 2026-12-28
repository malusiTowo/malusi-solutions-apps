import { afterEach, describe, expect, it, vi } from "vitest";
import { runTargets, type Mutate } from "./run";
import { renderSummary, type PackageSummary } from "./summary";
import type { MutationTarget } from "./targets";

const api: MutationTarget = { name: "@repo/api", dir: "packages/api", breakThreshold: null };
const sms: MutationTarget = { name: "@repo/sms", dir: "packages/sms", breakThreshold: null };
const db: MutationTarget = { name: "@repo/db", dir: "packages/db", breakThreshold: null };

function summaryFor(target: MutationTarget): PackageSummary {
  return {
    name: target.name,
    files: [],
    metrics: {
      pending: 0,
      killed: 3,
      timeout: 0,
      survived: 1,
      noCoverage: 0,
      runtimeErrors: 0,
      compileErrors: 0,
      ignored: 0,
      totalDetected: 3,
      totalUndetected: 1,
      totalInvalid: 0,
      totalValid: 4,
      totalMutants: 4,
      totalCovered: 4,
      mutationScore: 75,
      mutationScoreBasedOnCoveredCode: 75,
    },
  };
}

describe("runTargets", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps going after a package crashes and records it as failed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const mutate = vi.fn<Mutate>(async (target) => {
      if (target === sms) {
        throw new Error("No tests were executed.");
      }
      return summaryFor(target);
    });

    const outcomes = await runTargets(
      new Map([
        [api, ["src/errors.ts"]],
        [sms, ["src/webhook.ts"]],
        [db, ["src/index.ts"]],
      ]),
      mutate,
    );

    expect(mutate).toHaveBeenCalledTimes(3);
    expect(outcomes.map((outcome) => outcome.kind)).toEqual(["mutated", "failed", "mutated"]);

    const markdown = renderSummary(outcomes, "Mutated changed files.");
    expect(markdown).toContain("| &#64;repo/api | 75.00% |");
    expect(markdown).toContain("| &#64;repo/sms | Stryker failed, see the job log |");
    expect(markdown).toContain("| &#64;repo/db | 75.00% |");
  });

  it("skips packages with nothing to mutate without running Stryker", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const mutate = vi.fn<Mutate>(async (target) => summaryFor(target));

    const outcomes = await runTargets(
      new Map([
        [api, []],
        [sms, ["src/webhook.ts"]],
      ]),
      mutate,
    );

    expect(mutate).toHaveBeenCalledExactlyOnceWith(sms, ["src/webhook.ts"]);
    expect(outcomes).toEqual([
      { kind: "skipped", name: "@repo/api" },
      { kind: "mutated", summary: summaryFor(sms) },
    ]);
  });
});
