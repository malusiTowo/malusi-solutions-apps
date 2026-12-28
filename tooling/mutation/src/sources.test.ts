import { describe, expect, it } from "vitest";
import {
  isProductionSource,
  parseNulSeparated,
  selectSources,
  toMutatePattern,
  touchesHarness,
  unaddressableReason,
} from "./sources";
import type { MutationTarget } from "./targets";
import { strykerMatches } from "./testing";

const api: MutationTarget = { name: "@repo/api", dir: "packages/api", breakThreshold: null };
const sms: MutationTarget = { name: "@repo/sms", dir: "packages/sms", breakThreshold: null };

describe("isProductionSource", () => {
  it.each(["src/index.ts", "src/providers/sent.ts", "src/a b ü.ts", "src/.cache/index.ts"])(
    "accepts %s",
    (file) => {
      expect(isProductionSource(file)).toBe(true);
    },
  );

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
  ])("rejects %s", (file) => {
    expect(isProductionSource(file)).toBe(false);
  });
});

// Names whose glob syntax Stryker can be made to match literally.
const addressable = [
  "src/*.ts",
  "src/a?.ts",
  "src/[id].ts",
  "src/[!a].ts",
  "src/[[].ts",
  "src/a]b.ts",
  "src/(group).ts",
  "src/{x}.ts",
  "src/{a}{b}.ts",
  "src/{1..3}.ts",
  "src/{a..c}.ts",
  "src/!negated.ts",
  "src/!(x).ts",
  "src/+(a|b).ts",
  "src/@(a).ts",
  "src/?(a).ts",
  "src/*(a).ts",
  "src/#hash.ts",
  "src/a,b.ts",
  "src/a..b.ts",
  "src/a b ü.ts",
  "src/**/x.ts",
];

describe("toMutatePattern", () => {
  it.each(addressable)("makes Stryker's FileMatcher select %s", (file) => {
    expect(strykerMatches(toMutatePattern(file), file)).toBe(true);
  });

  it.each(addressable)("makes Stryker's FileMatcher select nothing but %s", (file) => {
    const others = [
      "src/index.ts",
      "src/a.ts",
      "src/b.ts",
      "src/x.ts",
      "src/id.ts",
      "src/ab.ts",
      "src/group.ts",
      "src/negated.ts",
      "src/errors.test.ts",
      "src/nested/x.ts",
      ...addressable,
    ].filter((other) => other !== file);
    for (const other of others) {
      expect(strykerMatches(toMutatePattern(file), other), other).toBe(false);
    }
  });

  it("emits no backslash for Stryker's path normalisation to rewrite", () => {
    for (const file of addressable) {
      expect(toMutatePattern(file)).not.toContain("\\");
    }
  });
});

describe("unaddressableReason", () => {
  it.each(addressable)("accepts %s", (file) => {
    expect(unaddressableReason(file)).toBeUndefined();
  });

  it.each([
    ["src/{a,b}.ts", "brace"],
    ["src/{a,b}{c}.ts", "brace"],
    ["src/x{a,b}y{c}.ts", "brace"],
    ["src/back\\slash.ts", "backslash"],
    ["src/.cache/index.ts", "hidden"],
    ["src/.index.ts", "hidden"],
  ])("rejects %s (%s)", (file, reason) => {
    expect(unaddressableReason(file)).toContain(reason);
  });

  it("guards a real gap: Stryker cannot select a brace-expanding name", () => {
    expect(strykerMatches(toMutatePattern("src/{a,b}.ts"), "src/{a,b}.ts")).toBe(false);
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
    expect(selected.get(api)).toEqual({ files: ["src/errors.ts"], unaddressable: [] });
    expect(selected.get(sms)).toEqual({ files: ["src/webhook.ts"], unaddressable: [] });
  });

  it("gives a target with no production changes an empty selection", () => {
    const selected = selectSources(["packages/api/src/errors.test.ts"], [api, sms]);
    expect(selected.get(api)).toEqual({ files: [], unaddressable: [] });
    expect(selected.get(sms)).toEqual({ files: [], unaddressable: [] });
  });

  it("does not treat a sibling directory sharing the prefix as the target", () => {
    const selected = selectSources(["packages/api-client/src/index.ts"], [api]);
    expect(selected.get(api)?.files).toEqual([]);
  });

  it("deduplicates and sorts", () => {
    const selected = selectSources(
      ["packages/api/src/yoga.ts", "packages/api/src/builder.ts", "packages/api/src/yoga.ts"],
      [api],
    );
    expect(selected.get(api)?.files).toEqual(["src/builder.ts", "src/yoga.ts"]);
  });

  it("keeps paths with spaces and unicode intact", () => {
    const selected = selectSources(["packages/sms/src/nouveau fichier é.ts"], [sms]);
    expect(selected.get(sms)?.files).toEqual(["src/nouveau fichier é.ts"]);
  });

  it("sets aside sources Stryker cannot select instead of dropping them", () => {
    const selected = selectSources(
      ["packages/api/src/{a,b}.ts", "packages/api/src/errors.ts"],
      [api],
    );
    expect(selected.get(api)?.files).toEqual(["src/errors.ts"]);
    expect(selected.get(api)?.unaddressable.map(({ file }) => file)).toEqual(["src/{a,b}.ts"]);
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

describe("parseNulSeparated", () => {
  it("splits on NUL and drops the trailing terminator", () => {
    expect(parseNulSeparated("a.ts\0dir/b c.ts\0")).toEqual(["a.ts", "dir/b c.ts"]);
  });

  it("returns nothing for empty output", () => {
    expect(parseNulSeparated("")).toEqual([]);
  });
});
