import * as fc from "fast-check";
import type { MutationTestResult } from "mutation-testing-report-schema";
import { describe, expect, it } from "vitest";
import { isProductionSource, selectSources, toMutatePattern, unaddressableReason } from "./sources";
import { escapeMarkdown, renderSummary, summarize } from "./summary";
import type { MutationTarget } from "./targets";
import { strykerMatches } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Changed file names and report content come from the PR under test, so they are
 * attacker-controlled input to the CI job. These properties pin the two places that
 * input is interpreted: as a glob by Stryker, and as Markdown by GitHub.
 */

const target: MutationTarget = { name: "@repo/api", dir: "packages/api", breakThreshold: null };

// Glob syntax is over-represented so the matcher properties exercise the escaping.
const globHeavy = fc.string({
  unit: fc.constantFrom(..."*?[]{}()!+@#,|^$-.ab "),
  minLength: 1,
  maxLength: 12,
});

const segment = fc
  .oneof(fc.string({ unit: "grapheme", minLength: 1, maxLength: 12 }), globHeavy)
  .filter((s) => !s.includes("/"));

const sourcePath = fc
  .array(segment, { minLength: 1, maxLength: 3 })
  .map((segments) => `src/${segments.join("/")}.ts`)
  .filter(isProductionSource);

/** A production source Stryker can be made to select exactly. */
const addressablePath = sourcePath.filter((file) => unaddressableReason(file) === undefined);

const SAFE_OUTPUT = /^(?:[A-Za-z0-9 .,/:-]|&#\d+;)*$/;

const decode = (text: string) =>
  text.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)));

describe("toMutatePattern (fuzz)", () => {
  it("makes Stryker's FileMatcher select the file it was built from", async () => {
    await fc.assert(
      fc.property(addressablePath, (file) => {
        expect(strykerMatches(toMutatePattern(file), file)).toBe(true);
      }),
    );
  });

  it("never makes Stryker's FileMatcher select a different file", async () => {
    await fc.assert(
      fc.property(addressablePath, sourcePath, (file, other) => {
        fc.pre(file !== other);
        expect(strykerMatches(toMutatePattern(file), other)).toBe(false);
      }),
    );
  });
});

describe("selectSources (fuzz)", () => {
  it("only ever selects production sources from inside the target", async () => {
    await fc.assert(
      fc.property(
        fc.array(
          fc.oneof(
            fc.string(),
            sourcePath.map((p) => `packages/api/${p}`),
          ),
        ),
        (paths) => {
          const selection = selectSources(paths, [target]).get(target);
          const files = selection?.files ?? [];
          const unaddressable = selection?.unaddressable.map(({ file }) => file) ?? [];
          for (const file of files) {
            expect(isProductionSource(file)).toBe(true);
            expect(unaddressableReason(file)).toBeUndefined();
            expect(paths).toContain(`packages/api/${file}`);
          }
          // Every production source lands in exactly one list: none silently dropped.
          const sources = new Set(
            paths
              .filter((path) => path.startsWith("packages/api/"))
              .map((path) => path.slice("packages/api/".length))
              .filter(isProductionSource),
          );
          expect(new Set([...files, ...unaddressable])).toEqual(sources);
          expect(files.filter((file) => unaddressable.includes(file))).toEqual([]);
        },
      ),
    );
  });
});

describe("escapeMarkdown (fuzz)", () => {
  it("emits only safe characters and character references", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "binary" }), (text) => {
        expect(escapeMarkdown(text)).toMatch(SAFE_OUTPUT);
      }),
    );
  });

  it("round-trips to the input with whitespace collapsed", async () => {
    await fc.assert(
      fc.property(fc.string({ unit: "binary" }), (text) => {
        expect(decode(escapeMarkdown(text))).toBe(text.replace(/\s+/g, " "));
      }),
    );
  });
});

describe("renderSummary (fuzz)", () => {
  it("keeps every table row's column count whatever the report contains", async () => {
    await fc.assert(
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
          // Package table, file table, surviving-mutant table.
          expect(new Set(columns)).toEqual(new Set([8, 6, 3]));
        },
      ),
    );
  });
});
