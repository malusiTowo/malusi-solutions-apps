import { describe, expect, it } from "vitest";
import { annotationsEndpoint } from "./client";
import { formatSource, parseSourceAttribute } from "./source";

describe("parseSourceAttribute", () => {
  it("parses file:line and file:line:column", () => {
    expect(parseSourceAttribute("apps/demo/page.tsx:12")).toEqual({
      file: "apps/demo/page.tsx",
      line: 12,
    });
    expect(parseSourceAttribute(" apps/demo/page.tsx:12:5 ")).toEqual({
      file: "apps/demo/page.tsx",
      line: 12,
      column: 5,
    });
  });

  it("rejects missing or malformed positions", () => {
    for (const value of [
      "",
      "apps/demo/page.tsx",
      "page.tsx:",
      ":12",
      "page.tsx:x",
      "page.tsx:0",
      "page.tsx:-1",
    ]) {
      expect(parseSourceAttribute(value), value).toBeUndefined();
    }
    expect(parseSourceAttribute(null)).toBeUndefined();
  });

  it("rejects paths that leave the repo", () => {
    expect(parseSourceAttribute("../../etc/passwd:1")).toBeUndefined();
    expect(parseSourceAttribute("/etc/passwd:1")).toBeUndefined();
  });

  it("stays fast on long adversarial values", () => {
    const hostile = `${"1:".repeat(50_000)}x`;
    const started = performance.now();
    expect(parseSourceAttribute(hostile)).toBeUndefined();
    expect(performance.now() - started).toBeLessThan(250);
  });

  it("round-trips through formatSource", () => {
    const source = { file: "apps/demo/(tabs)/[id].tsx", line: 3, column: 9 };
    expect(parseSourceAttribute(formatSource(source))).toEqual(source);
  });
});

describe("annotationsEndpoint", () => {
  it("trims any number of trailing slashes in linear time", () => {
    expect(annotationsEndpoint("http://10.0.0.2:3000///")).toBe(
      "http://10.0.0.2:3000/api/dev/annotations",
    );
    const started = performance.now();
    annotationsEndpoint(`http://x${"/".repeat(200_000)}a${"/".repeat(200_000)}`);
    expect(performance.now() - started).toBeLessThan(250);
  });
});
