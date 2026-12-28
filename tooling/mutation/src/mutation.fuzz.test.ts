import path from "node:path";
import * as fc from "fast-check";
import { minimatch } from "minimatch";
import type { MutationTestResult } from "mutation-testing-report-schema";
import { describe, expect, it } from "vitest";
import { isProductionSource, selectSources, toMutatePattern } from "./sources";
import { escapeMarkdown, renderSummary, summarize } from "./summary";
import type { MutationTarget } from "./targets";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Changed file names and report content come from the PR under test, so they are
 * attacker-controlled input to the CI job. These properties pin the two places that
 * input is interpreted: as a glob by Stryker, and as Markdown by GitHub.
 */

const target: MutationTarget = { name: "@repo/api", dir: "packages/api", breakThreshold: null };

// A path segment as isProductionSource accepts it: non-empty, no slash, not hidden.
const segment = fc
  .string({ unit: "grapheme", minLength: 1, maxLength: 12 })
  .filter((s) => !s.includes("/") && !s.startsWith("."));

const sourcePath = fc
  .array(segment, { minLength: 1, maxLength: 3 })
  .map((segments) => `src/${segments.join("/")}.ts`)
  .filter(isProductionSource);

const strykerMatches = (pattern: string, file: string) =>
  minimatch(path.resolve("/pkg", file), path.resolve("/pkg", pattern), { dot: false });

const SAFE_OUTPUT = /^(?:[A-Za-z0-9 .,/:-]|&#\d+;)*$/;

const decode = (text: string) =>
  text.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));

describe("toMutatePattern (fuzz)", () => {
  it("matches exactly the file it was built from", () => {
    fc.assert(
      fc.property(sourcePath, (file) => {
        expect(strykerMatches(toMutatePattern(file), file)).toBe(true);
      }),
    );
  });

  it("never matches a different file", () => {
    fc.assert(
      fc.property(sourcePath, sourcePath, (file, other) => {
        fc.pre(path.resolve("/pkg", file) !== path.resolve("/pkg", other));
        expect(strykerMatches(toMutatePattern(file), other)).toBe(false);
      }),
    );
  });
});

describe("selectSources (fuzz)", () => {
  it("only ever selects production sources from inside the target", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.string(),
            sourcePath.map((p) => `packages/api/${p}`),
          ),
        ),
        (paths) => {
          const selected = selectSources(paths, [target]).get(target) ?? [];
          for (const file of selected) {
            expect(isProductionSource(file)).toBe(true);
            expect(paths).toContain(`packages/api/${file}`);
          }
        },
      ),
    );
  });
});

describe("escapeMarkdown (fuzz)", () => {
  it("emits only safe characters and character references", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (text) => {
        expect(escapeMarkdown(text)).toMatch(SAFE_OUTPUT);
      }),
    );
  });

  it("round-trips to the input with whitespace collapsed", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (text) => {
        expect(decode(escapeMarkdown(text))).toBe(text.replace(/\s+/g, " "));
      }),
    );
  });
});

describe("renderSummary (fuzz)", () => {
  it("keeps every table row's column count whatever the report contains", () => {
    fc.assert(
      fc.property(
        sourcePath,
        fc.string({ unit: "binary" }),
        fc.string(),
        (file, replacement, mutator) => {
          const report: MutationTestResult = {
            schemaVersion: "1.0",
            thresholds: { high: 80, low: 60 },
            files: {
              [file]: {
                language: "typescript",
                source: "",
                mutants: [
                  {
                    id: "1",
                    mutatorName: mutator,
                    replacement,
                    status: "Survived",
                    location: { start: { line: 1, column: 1 }, end: { line: 1, column: 2 } },
                  },
                ],
              },
            },
          };
          const markdown = renderSummary(
            [{ kind: "mutated", summary: summarize(target.name, "packages/api/", report) }],
            "fuzz",
          );
          const rows = markdown.split("\n").filter((line) => line.startsWith("|"));
          // Splitting "| a | b |" on pipes leaves an empty string at each edge.
          const columns = rows.map((line) => line.split("|").length - 2);
          // Package table, file table, undetected-mutant table.
          expect(new Set(columns)).toEqual(new Set([8, 6, 4]));
        },
      ),
    );
  });
});
