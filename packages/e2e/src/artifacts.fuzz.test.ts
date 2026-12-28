import * as path from "node:path";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isInside, planArtifacts, resolveInside, summarize, summaryMarkdown } from "./artifacts";
import { fakeReport } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const SOURCE_ROOT = "/repo/apps/demo/api/e2e";
const OUT = "/opt/cursor/artifacts";
const SAFE_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webm|png)$/;

const hostile = fc.oneof(
  fc.string({ unit: "grapheme", maxLength: 120 }),
  fc
    .array(
      fc.constantFrom(
        "..",
        "/",
        "\\",
        ".",
        "🚀",
        "é",
        " ",
        "\u0000",
        "key-screen:",
        ".png",
        ".webm",
      ),
      {
        maxLength: 25,
      },
    )
    .map((p) => p.join("")),
);

const sourcePath = fc.oneof(
  hostile,
  hostile.map((h) => `${SOURCE_ROOT}/test-results/${h}`),
  hostile.map((h) => `${SOURCE_ROOT}/test-results/${h}.webm`),
  hostile.map((h) => `${SOURCE_ROOT}/../${h}.png`),
  fc.constantFrom("/etc/passwd", `${SOURCE_ROOT}-evil/x.webm`, `${SOURCE_ROOT}/../../x.webm`),
);

const attachment = fc.record({
  name: fc.oneof(
    fc.constantFrom("video", "screenshot", "trace"),
    hostile.map((h) => `key-screen:${h}`),
    hostile,
  ),
  contentType: fc.constantFrom("video/webm", "image/png", "application/zip", "text/plain"),
  path: sourcePath,
});

const wellFormedReport = fc
  .record({
    app: hostile,
    tests: fc.array(
      fc.record({
        title: hostile,
        project: hostile,
        flow: fc.option(hostile, { nil: undefined }),
        outcome: fc.constantFrom("expected", "unexpected", "flaky", "skipped") as fc.Arbitrary<
          "expected" | "unexpected" | "flaky" | "skipped"
        >,
        attempts: fc.array(
          fc.record({ status: hostile, attachments: fc.array(attachment, { maxLength: 4 }) }),
          { minLength: 1, maxLength: 3 },
        ),
      }),
      { maxLength: 12 },
    ),
  })
  .map(({ app, tests }) => fakeReport(app, tests));

const anyReport = fc.oneof(wellFormedReport, fc.jsonValue(), fc.anything());

describe("artifact collector under adversarial reports", () => {
  it("never throws, and only plans safe, unique names for sources inside the e2e folder", async () => {
    await fc.assert(
      fc.property(anyReport, (report) => {
        const plan = planArtifacts(report, { sourceRoot: SOURCE_ROOT });
        const names = plan.files.map((f) => f.file);
        expect(new Set(names).size).toBe(names.length);
        for (const file of plan.files) {
          expect(file.file).toMatch(SAFE_FILE);
          expect(file.file.length).toBeLessThanOrEqual(170);
          expect(isInside(SOURCE_ROOT, file.source)).toBe(true);
          expect(path.dirname(resolveInside(OUT, file.file))).toBe(OUT);
        }
      }),
    );
  });

  it("summarises any report into Markdown without breaking the table", async () => {
    await fc.assert(
      fc.property(anyReport, (report) => {
        const plan = planArtifacts(report, { sourceRoot: SOURCE_ROOT });
        const summary = summarize(plan.tests);
        expect(
          summary.passed + summary.failed + summary.flaky + summary.skipped,
        ).toBeLessThanOrEqual(plan.tests.length);
        const md = summaryMarkdown(
          summary,
          plan.files.map((f) => f.file),
        );
        // Every list item stays a single line with no stray table separators.
        for (const line of md.split("\n").filter((l) => l.startsWith("- "))) {
          expect(line).not.toContain("|");
        }
        expect(md.split("\n").filter((l) => l.startsWith("|"))).toHaveLength(3);
      }),
    );
  });

  it("does not let retries hide a failure: a flaky test is always reported as flaky", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), hostile, (retries, title) => {
        const attempts = [
          ...Array.from({ length: retries }, () => ({ status: "failed" })),
          { status: "passed" },
        ];
        const report = fakeReport("demo", [
          { title, project: "desktop", outcome: "flaky", attempts },
        ]);
        const [test] = planArtifacts(report, { sourceRoot: SOURCE_ROOT }).tests;
        expect(test?.retries).toBe(retries);
        const summary = summarize(planArtifacts(report, { sourceRoot: SOURCE_ROOT }).tests);
        expect(summary.flaky).toBe(1);
        expect(summaryMarkdown(summary, [])).toContain("### Flaky");
      }),
    );
  });
});
