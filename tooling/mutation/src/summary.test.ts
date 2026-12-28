import type { MutantResult, MutationTestResult } from "mutation-testing-report-schema";
import { describe, expect, it } from "vitest";
import {
  escapeMarkdown,
  formatScore,
  MAX_LISTED_MUTANTS,
  renderSummary,
  summarize,
  type PackageOutcome,
} from "./summary";

let nextId = 0;

function mutant(
  status: MutantResult["status"],
  line: number,
  replacement = "true",
  mutatorName = "ConditionalExpression",
): MutantResult {
  nextId += 1;
  return {
    id: String(nextId),
    mutatorName,
    replacement,
    status,
    location: { start: { line, column: 3 }, end: { line, column: 9 } },
  };
}

function report(files: Record<string, readonly MutantResult[]>): MutationTestResult {
  return {
    schemaVersion: "1.0",
    thresholds: { high: 80, low: 60 },
    files: Object.fromEntries(
      Object.entries(files).map(([name, mutants]) => [
        name,
        { language: "typescript", source: "", mutants: [...mutants] },
      ]),
    ),
  };
}

describe("summarize", () => {
  const summary = summarize(
    "@repo/sms",
    "packages/sms/",
    report({
      "src/webhook.ts": [
        mutant("Killed", 4),
        mutant("Survived", 12),
        mutant("NoCoverage", 2),
        mutant("CompileError", 7),
        mutant("Timeout", 9),
      ],
      "src/providers/sent.ts": [mutant("Killed", 1)],
    }),
  );

  it("totals the package, ignoring compile errors in the score", () => {
    expect(summary.metrics.killed).toBe(2);
    expect(summary.metrics.timeout).toBe(1);
    expect(summary.metrics.survived).toBe(1);
    expect(summary.metrics.noCoverage).toBe(1);
    expect(summary.metrics.compileErrors).toBe(1);
    expect(summary.metrics.mutationScore).toBe(60);
  });

  it("lists files repo-relative and sorted", () => {
    expect(summary.files.map((file) => file.file)).toEqual([
      "packages/sms/src/providers/sent.ts",
      "packages/sms/src/webhook.ts",
    ]);
  });

  it("keeps only survived and uncovered mutants, in source order", () => {
    const webhook = summary.files.find((file) => file.file.endsWith("webhook.ts"));
    expect(webhook?.undetected.map((m) => [m.line, m.status])).toEqual([
      [2, "NoCoverage"],
      [12, "Survived"],
    ]);
  });
});

describe("formatScore", () => {
  it("formats to two decimals and reports NaN as n/a", () => {
    expect(formatScore(31.5)).toBe("31.50%");
    expect(formatScore(Number.NaN)).toBe("n/a");
  });
});

describe("escapeMarkdown", () => {
  it("leaves plain paths readable", () => {
    expect(escapeMarkdown("packages/api/src/errors.ts:12:3")).toBe(
      "packages/api/src/errors.ts:12:3",
    );
  });

  it("neutralises table, HTML and emphasis syntax", () => {
    expect(escapeMarkdown("a | b")).toBe("a &#124; b");
    expect(escapeMarkdown("<script>")).toBe("&#60;script&#62;");
    expect(escapeMarkdown("*x* _y_ `z`")).toBe("&#42;x&#42; &#95;y&#95; &#96;z&#96;");
  });

  it("collapses newlines so a value cannot break out of its table row", () => {
    expect(escapeMarkdown("a\n| b |\r\nc")).toBe("a &#124; b &#124; c");
  });

  it("encodes astral characters as a single reference", () => {
    expect(escapeMarkdown("🙂")).toBe("&#128578;");
  });
});

/** The part of a summary between the surviving and uncovered mutant sections. */
function survivorRows(markdown: string): string {
  return markdown.slice(
    markdown.indexOf("Surviving mutants"),
    markdown.indexOf("Uncovered mutants"),
  );
}

describe("renderSummary", () => {
  const sms = summarize(
    "@repo/sms",
    "packages/sms/",
    report({ "src/webhook.ts": [mutant("Killed", 1), mutant("Survived", 2, "a || b")] }),
  );

  it("reports skipped packages as nothing to mutate", () => {
    const outcomes: PackageOutcome[] = [
      { kind: "skipped", name: "@repo/api" },
      { kind: "mutated", summary: sms },
    ];
    const markdown = renderSummary(outcomes, "Mutated changed files.");
    expect(markdown).toContain("| &#64;repo/api | Nothing to mutate |");
    expect(markdown).toContain("| &#64;repo/sms | 50.00% | 1 | 0 | 1 | 0 | 0 | 2 |");
    expect(markdown).toContain("<summary>Surviving mutants (1)</summary>");
    expect(markdown).toContain(
      "| packages/sms/src/webhook.ts:2:3 | ConditionalExpression | <code>a &#124;&#124; b</code> |",
    );
  });

  it("reports a crashed package as failed alongside the packages that finished", () => {
    const outcomes: PackageOutcome[] = [
      { kind: "mutated", summary: sms },
      { kind: "failed", name: "@repo/api" },
    ];
    const markdown = renderSummary(outcomes, "Mutated changed files.");
    expect(markdown).toContain("| &#64;repo/sms | 50.00% |");
    expect(markdown).toContain("| &#64;repo/api | Stryker failed, see the job log |");
  });

  it("never lets uncovered mutants crowd out surviving ones", () => {
    const crowded = summarize(
      "@repo/sms",
      "packages/sms/",
      report({
        "src/a.ts": Array.from({ length: MAX_LISTED_MUTANTS + 10 }, (_, i) =>
          mutant("NoCoverage", i + 1),
        ),
        "src/z.ts": [mutant("Survived", 7), mutant("Survived", 8)],
      }),
    );
    const markdown = renderSummary([{ kind: "mutated", summary: crowded }], "All files.");
    expect(markdown).toContain("<summary>Surviving mutants (2)</summary>");
    expect(survivorRows(markdown).match(/^\| packages\/sms\/src\/z\.ts:\d+:3 \|/gm)).toHaveLength(
      2,
    );
    expect(markdown).toContain(`<summary>Uncovered mutants (${MAX_LISTED_MUTANTS + 10})</summary>`);
    expect(markdown).toContain("…and 10 more. See the HTML report artifact.");
    // Survivors are listed before the uncovered section starts.
    expect(markdown.indexOf("Surviving mutants")).toBeLessThan(
      markdown.indexOf("Uncovered mutants"),
    );
  });

  it("caps each section separately and points at the HTML report", () => {
    const many = summarize(
      "@repo/api",
      "packages/api/",
      report({
        "src/errors.ts": Array.from({ length: MAX_LISTED_MUTANTS + 5 }, (_, i) =>
          mutant("Survived", i + 1),
        ),
      }),
    );
    const markdown = renderSummary([{ kind: "mutated", summary: many }], "All files.");
    expect(markdown).toContain(`Surviving mutants (${MAX_LISTED_MUTANTS + 5})`);
    expect(markdown).not.toContain("Uncovered mutants");
    expect(markdown).toContain("…and 5 more. See the HTML report artifact.");
    expect(markdown.match(/^\| packages\/api\/src\/errors\.ts:\d+:3 \|/gm)).toHaveLength(
      MAX_LISTED_MUTANTS,
    );
  });

  it("says so when every mutant was detected", () => {
    const clean = summarize(
      "@repo/api",
      "packages/api/",
      report({ "src/a.ts": [mutant("Killed", 1)] }),
    );
    expect(renderSummary([{ kind: "mutated", summary: clean }], "All files.")).toContain(
      "No surviving or uncovered mutants.",
    );
  });
});
