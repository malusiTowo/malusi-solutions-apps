import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  approves,
  freshApprovals,
  parseApprovals,
  readBaseApprovals,
  type Approval,
} from "./approvals";
import { compareSchemas } from "./compare";
import { codeFence, codeSpan, escapeMarkdown } from "./summary";
import { oneLine } from "./text";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Adversarial coverage for everything that handles PR-controlled text: schema SDL,
 * the approvals file, and the summary that echoes both. `*.test.ts` pins behaviour;
 * these assert the invariants hold for any input.
 */

const markdownish = fc.string({
  unit: fc.oneof(
    fc.constantFrom(..."|`*_[]()<>&#!\\\n\r\u0085\u2028\u2029~:-.+{}"),
    fc.string({ unit: "grapheme", minLength: 1, maxLength: 1 }),
  ),
  maxLength: 80,
});

const SDL_FRAGMENTS = [
  "type Query { a: String }",
  "type Query {",
  "scalar DateTime",
  "input I @oneOf { a: String b: Int }",
  "enum E { A B }",
  "directive @d on FIELD",
  '"""☃ desc"""',
  "extend type Query { b: Int }",
  "schema { query: Query }",
  "union U = Query",
  "}",
  "@",
  "\0",
];
const sdl = fc.oneof(
  fc.string({ maxLength: 120 }),
  fc.array(fc.constantFrom(...SDL_FRAGMENTS), { maxLength: 6 }).map((parts) => parts.join("\n")),
);

describe("escapeMarkdown", () => {
  it("never emits a line break, raw HTML or an unescaped table pipe", async () => {
    await fc.assert(
      fc.property(markdownish, (text) => {
        const out = escapeMarkdown(text);
        expect(out).not.toMatch(/[\r\n\u0085\u2028\u2029<>]/);
        expect(out).not.toMatch(/(?<!\\)\|/);
        // Every backslash in the output is either an escape or an escaped backslash.
        expect(out.replace(/\\[\\`*_{}[\]()#+\-.!|~:]/g, "")).not.toContain("\\");
      }),
    );
  });
});

describe("oneLine", () => {
  it("never emits any Unicode line break", async () => {
    await fc.assert(
      fc.property(markdownish, (text) => {
        expect(oneLine(text)).not.toMatch(/[\r\n\u0085\u2028\u2029]/);
      }),
    );
  });
});

describe("codeFence / codeSpan", () => {
  it("a fence is always longer than any backtick run it wraps", async () => {
    await fc.assert(
      fc.property(markdownish, (text) => {
        const fence = codeFence(text);
        expect(fence.length).toBeGreaterThanOrEqual(3);
        expect(text).not.toContain(fence);
      }),
    );
  });

  it("a span's delimiter never occurs inside it and it stays on one line", async () => {
    await fc.assert(
      fc.property(
        markdownish.filter((t) => t !== ""),
        (text) => {
          const span = codeSpan(text);
          const delimiter = /^`+/.exec(span)?.[0] ?? "";
          const inner = span.slice(delimiter.length, span.length - delimiter.length);
          const longestInner = Math.max(0, ...(inner.match(/`+/g) ?? []).map((run) => run.length));
          expect(span.endsWith(delimiter)).toBe(true);
          expect(delimiter.length).toBeGreaterThan(longestInner);
          expect(span).not.toMatch(/[\r\n]/);
        },
      ),
    );
  });
});

describe("compareSchemas", () => {
  it("never throws on arbitrary SDL on either side", async () => {
    await fc.assert(
      fc.asyncProperty(fc.option(sdl, { nil: null }), sdl, async (base, head) => {
        const report = await compareSchemas({ product: "p", file: "f", base, head });
        expect(["new", "unchanged", "changed", "invalid"]).toContain(report.status);
        expect(report.status === "invalid").toBe(report.error !== null);
      }),
    );
  });

  it("a schema compared with itself has no changes", async () => {
    const valid = fc
      .array(fc.stringMatching(/^[a-z][a-zA-Z0-9]{0,8}$/), { minLength: 1, maxLength: 8 })
      .map(
        (fields) =>
          `type Query {\n${[...new Set(fields)].map((f) => `  ${f}: String`).join("\n")}\n}`,
      );
    await fc.assert(
      fc.asyncProperty(valid, async (schema) => {
        const report = await compareSchemas({
          product: "p",
          file: "f",
          base: schema,
          head: schema,
        });
        expect(report).toMatchObject({ status: "unchanged", changes: [] });
      }),
    );
  });
});

describe("approvals", () => {
  it("parseApprovals either returns entries or throws a SchemaCompatError", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.json(),
          fc.jsonValue().map((v) => JSON.stringify({ approvals: v })),
        ),
        (text) => {
          try {
            const parsed = parseApprovals(text, "f");
            for (const entry of parsed) expect(entry.reason.trim()).not.toBe("");
          } catch (error) {
            expect((error as Error).name).toBe("SchemaCompatError");
          }
        },
      ),
    );
  });

  const approval = fc.record(
    {
      product: fc.constantFrom("habitual", "acme"),
      type: fc.constantFrom("FIELD_REMOVED", "TYPE_REMOVED"),
      path: fc.constantFrom("Query.a", "Query.b"),
      reason: fc.constantFrom("r1", "r2"),
    },
    { requiredKeys: ["product", "type", "reason"] },
  );

  it("no approval present on the base is ever fresh", async () => {
    await fc.assert(
      fc.property(fc.array(approval), fc.array(approval), (head, base) => {
        let fresh: readonly Approval[];
        try {
          fresh = freshApprovals(head, { valid: true, approvals: base }, "f");
        } catch (error) {
          // Only ever for two added entries sharing a target, never silently.
          expect((error as Error).message).toMatch(/more than one approval/);
          return;
        }
        for (const entry of fresh) {
          expect(base.some((b) => JSON.stringify(b) === JSON.stringify(entry))).toBe(false);
        }
        const targets = fresh.map((a) => JSON.stringify([a.product, a.type, a.path ?? null]));
        expect(new Set(targets).size).toBe(targets.length);
      }),
    );
  });

  it("an approval merged into a malformed base file is never fresh", async () => {
    await fc.assert(
      fc.property(approval, fc.array(approval), fc.string(), (entry, others, junk) => {
        const entries = [...others, entry].map((a) => JSON.stringify(a)).join(",");
        const base = readBaseApprovals(`${junk}{ "approvals": [${entries}`, "f");
        expect(base.valid).toBe(false);
        expect(freshApprovals([entry], base, "f")).toEqual([]);
      }),
    );
  });

  it("approves only its exact product, type and path", async () => {
    await fc.assert(
      fc.property(approval, approval, (a, b) => {
        const change = {
          type: b.type,
          path: b.path ?? null,
          message: "",
          level: "BREAKING" as const,
          reason: null,
        };
        expect(approves(a, b.product, change)).toBe(
          a.product === b.product && a.type === b.type && (a.path ?? null) === (b.path ?? null),
        );
      }),
    );
  });
});
