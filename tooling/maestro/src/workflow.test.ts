import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { findRepoRoot } from "./discover";

/**
 * Guards the security shape of the Maestro workflow. It runs PR code on a runner,
 * so a later edit that widens permissions or interpolates PR-controlled values
 * into a shell should fail here, not in review.
 */

type Step = { uses?: string; run?: string; if?: string; with?: Record<string, unknown> };
type Job = {
  "continue-on-error"?: boolean;
  "timeout-minutes"?: number;
  permissions?: unknown;
  steps: Step[];
};
type Workflow = { on: Record<string, unknown>; permissions: unknown; jobs: Record<string, Job> };

const root = findRepoRoot(import.meta.dirname);
const source = readFileSync(join(root, ".github/workflows/maestro.yml"), "utf8");
const workflow = parse(source) as Workflow;
const steps = Object.values(workflow.jobs).flatMap((job) => job.steps);

describe(".github/workflows/maestro.yml", () => {
  it("runs on pull_request with a read-only token", () => {
    expect(Object.keys(workflow.on)).not.toContain("pull_request_target");
    expect(workflow.on).toHaveProperty("pull_request");
    expect(workflow.permissions).toEqual({ contents: "read" });
    for (const job of Object.values(workflow.jobs)) expect(job.permissions).toBeUndefined();
  });

  it("does not keep the token in the checkout", () => {
    for (const step of steps.filter((s) => s.uses?.startsWith("actions/checkout@"))) {
      expect(step.with?.["persist-credentials"]).toBe(false);
    }
  });

  it("uses no secrets", () => {
    expect(source).not.toMatch(/\$\{\{\s*secrets\./);
  });

  it("pins every action to a full commit SHA", () => {
    for (const step of steps) {
      if (step.uses) expect(step.uses).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
    }
  });

  it("never interpolates an expression into a shell script", () => {
    for (const step of steps) {
      if (step.run) expect(step.run).not.toContain("${{");
    }
    // android-emulator-runner runs `script` through a shell too.
    for (const step of steps) {
      const script = step.with?.script;
      if (typeof script === "string") expect(script).not.toContain("${{");
    }
  });

  it("keeps the emulator job report-only and bounded", () => {
    const e2e = workflow.jobs.e2e!;
    expect(e2e["continue-on-error"]).toBe(true);
    expect(e2e["timeout-minutes"]).toBeLessThanOrEqual(90);
    for (const job of Object.values(workflow.jobs)) expect(job["timeout-minutes"]).toBeDefined();
  });

  it("uploads artifacts even when a Flow fails, with bounded retention", () => {
    const uploads = steps.filter((s) => s.uses?.startsWith("actions/upload-artifact@"));
    expect(uploads.length).toBeGreaterThan(0);
    for (const upload of uploads) {
      expect(upload.if).toBe("always()");
      expect(upload.with?.["retention-days"]).toBeLessThanOrEqual(30);
    }
    expect(uploads.some((u) => String(u.with?.name).includes("video"))).toBe(true);
  });

  it("verifies the Maestro download before using it", () => {
    const install = steps.find((s) => s.run?.includes("maestro.zip"));
    expect(install?.run).toMatch(/sha256sum --check/);
  });
});
