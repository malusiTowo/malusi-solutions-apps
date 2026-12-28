import path from "node:path";
import { minimatch } from "minimatch";
import { describe, expect, it } from "vitest";
import {
  isProductionSource,
  parseNulSeparated,
  selectSources,
  toMutatePattern,
  touchesHarness,
} from "./sources";
import type { MutationTarget } from "./targets";

const api: MutationTarget = { name: "@repo/api", dir: "packages/api", breakThreshold: null };
const sms: MutationTarget = { name: "@repo/sms", dir: "packages/sms", breakThreshold: null };

/** How Stryker matches a `mutate` entry: both sides resolved, hidden files off. */
const strykerMatches = (pattern: string, file: string) =>
  minimatch(path.resolve("/pkg", file), path.resolve("/pkg", pattern), { dot: false });

describe("isProductionSource", () => {
  it.each(["src/index.ts", "src/providers/sent.ts", "src/a b ü.ts"])("accepts %s", (file) => {
    expect(isProductionSource(file)).toBe(true);
  });

  it.each([
    "src/errors.test.ts",
    "src/errors.fuzz.test.ts",
    "src/types.d.ts",
    "src/schema.gen.ts",
    "src/component.tsx",
    "src/readme.md",
    "index.ts",
    "test/helpers.ts",
    "src",
    "src/",
    "src//index.ts",
    "src/.cache/index.ts",
    "src/.index.ts",
  ])("rejects %s", (file) => {
    expect(isProductionSource(file)).toBe(false);
  });
});

describe("selectSources", () => {
  it("groups production sources by target as package-relative paths", () => {
    const selected = selectSources(
      [
        "packages/sms/src/webhook.ts",
        "packages/api/src/errors.ts",
        "packages/api/src/errors.test.ts",
        "packages/sms/src/webhook.fuzz.test.ts",
        "packages/db/src/index.ts",
        "apps/habitual/core/src/index.ts",
        ".github/workflows/mutation.yml",
      ],
      [api, sms],
    );
    expect(selected.get(api)).toEqual(["src/errors.ts"]);
    expect(selected.get(sms)).toEqual(["src/webhook.ts"]);
  });

  it("gives a target with no production changes an empty list", () => {
    const selected = selectSources(["packages/api/src/errors.test.ts"], [api, sms]);
    expect(selected.get(api)).toEqual([]);
    expect(selected.get(sms)).toEqual([]);
  });

  it("does not treat a sibling directory sharing the prefix as the target", () => {
    const selected = selectSources(["packages/api-client/src/index.ts"], [api]);
    expect(selected.get(api)).toEqual([]);
  });

  it("deduplicates and sorts", () => {
    const selected = selectSources(
      ["packages/api/src/yoga.ts", "packages/api/src/builder.ts", "packages/api/src/yoga.ts"],
      [api],
    );
    expect(selected.get(api)).toEqual(["src/builder.ts", "src/yoga.ts"]);
  });

  it("keeps paths with spaces and unicode intact", () => {
    const selected = selectSources(["packages/sms/src/nouveau fichier é.ts"], [sms]);
    expect(selected.get(sms)).toEqual(["src/nouveau fichier é.ts"]);
  });
});

describe("touchesHarness", () => {
  const harness = ["tooling/mutation/", ".github/workflows/mutation.yml"];

  it("matches files inside a harness directory and exact harness files", () => {
    expect(touchesHarness(["tooling/mutation/src/cli.ts"], harness)).toBe(true);
    expect(touchesHarness([".github/workflows/mutation.yml"], harness)).toBe(true);
  });

  it("ignores everything else, including look-alike paths", () => {
    expect(
      touchesHarness(
        [
          "packages/api/src/errors.ts",
          "tooling/mutation-extra/index.ts",
          ".github/workflows/mutation.yml.bak",
          ".github/workflows/ci.yml",
        ],
        harness,
      ),
    ).toBe(false);
  });
});

describe("toMutatePattern", () => {
  it.each([
    "src/[id].ts",
    "src/{a,b}.ts",
    "src/*.ts",
    "src/a?.ts",
    "src/(group).ts",
    "src/+(a|b).ts",
    "src/!negated.ts",
    "src/back\\slash.ts",
    "src/a b ü.ts",
  ])("matches %s literally", (file) => {
    expect(strykerMatches(toMutatePattern(file), file)).toBe(true);
  });

  it("does not let glob syntax in a name match other files", () => {
    expect(strykerMatches(toMutatePattern("src/*.ts"), "src/index.ts")).toBe(false);
    expect(strykerMatches(toMutatePattern("src/{a,b}.ts"), "src/a.ts")).toBe(false);
    expect(strykerMatches(toMutatePattern("src/[ab].ts"), "src/a.ts")).toBe(false);
    expect(strykerMatches(toMutatePattern("src/a?.ts"), "src/ab.ts")).toBe(false);
  });
});

describe("parseNulSeparated", () => {
  it("splits on NUL and drops the trailing terminator", () => {
    expect(parseNulSeparated("a.ts\0dir/b c.ts\0")).toEqual(["a.ts", "dir/b c.ts"]);
  });

  it("returns nothing for empty output", () => {
    expect(parseNulSeparated("")).toEqual([]);
  });
});
