import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  confirmationEmailCopy,
  contentFor,
  drafts,
  localeNativeNames,
  uiFor,
} from "@mso-site/core/content";

const here = dirname(fileURLToPath(import.meta.url));
const fontPath = join(here, "noto-sans-sc.woff2");
const coreContent = join(here, "../../../core/src/content");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const charsFrom = (value: unknown, into: Set<string>): void => {
  if (typeof value === "string") {
    for (const ch of value) into.add(ch);
    return;
  }
  if (typeof value === "function" || value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const entry of value) charsFrom(entry, into);
    return;
  }
  for (const entry of Object.values(value)) charsFrom(entry, into);
};

const cmapFromFont = (): Set<number> => {
  const raw = execFileSync(
    "python3",
    [
      "-c",
      "from fontTools.ttLib import TTFont; import json,sys; print(json.dumps(sorted(TTFont(sys.argv[1]).getBestCmap())))",
      fontPath,
    ],
    { encoding: "utf8" },
  );
  return new Set(JSON.parse(raw) as number[]);
};

describe("Noto Sans SC subset", () => {
  it("covers every character used on Chinese pages, including 屑", () => {
    const used = new Set<string>();
    charsFrom(contentFor("zh"), used);
    charsFrom(uiFor("zh"), used);
    charsFrom(confirmationEmailCopy("zh"), used);
    charsFrom(localeNativeNames.zh, used);
    charsFrom(drafts.legal?.zh, used);
    for (const file of [
      join(coreContent, "ui/zh.ts"),
      join(coreContent, "drafts.ts"),
      ...walk(join(coreContent, "zh")),
    ]) {
      for (const ch of readFileSync(file, "utf8")) used.add(ch);
    }

    const cmap = cmapFromFont();
    const missing = [...used]
      .filter((ch) => ch.trim() !== "" && (ch.codePointAt(0) ?? 0) > 127)
      .filter((ch) => !cmap.has(ch.codePointAt(0) ?? 0))
      .toSorted();

    expect(cmap.has(0x5c51), "U+5C51 屑").toBe(true);
    expect(missing, missing.join("")).toEqual([]);
  });
});
