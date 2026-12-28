import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { APIRequestContext } from "@playwright/test";
import {
  ErrorCollector,
  formatProblems,
  isNetworkEcho,
  matchesAllowed,
  validateAllowlist,
  type AllowedError,
  type Problem,
} from "./problems";
import { guardRequest } from "./request-guard";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** Messages full of RegExp metacharacters, unicode and noise. */
const message = fc.oneof(
  fc.string({ unit: "grapheme", maxLength: 200 }),
  fc.string({ unit: "binary", maxLength: 200 }),
  fc
    .array(
      fc.constantFrom(
        ".*",
        "^",
        "$",
        "(",
        ")",
        "[",
        "]",
        "\\",
        "|",
        "?",
        "+",
        "{1}",
        "boom",
        " ",
        "\n",
      ),
      {
        maxLength: 30,
      },
    )
    .map((p) => p.join("")),
);
const url = fc.oneof(fc.webUrl(), fc.string({ maxLength: 80 }));

const problem: fc.Arbitrary<Problem> = fc.oneof(
  fc.record({ kind: fc.constant("pageerror" as const), message, url }),
  fc.record({ kind: fc.constant("console" as const), message, url }),
  fc.record({
    kind: fc.constant("http" as const),
    status: fc.integer({ min: 500, max: 599 }),
    method: fc.constantFrom("GET", "POST"),
    url,
  }),
  fc.record({
    kind: fc.constant("requestfailed" as const),
    failure: message,
    method: fc.constantFrom("GET", "POST"),
    url,
  }),
);

describe("zero-error guard under injected errors", () => {
  it("fails on any blocking problem when the allowlist is empty", async () => {
    await fc.assert(
      fc.property(fc.array(problem, { minLength: 1, maxLength: 20 }), (problems) => {
        const c = new ErrorCollector();
        problems.forEach((p) => c.record(p));
        const blocking = problems.filter((p) => p.kind !== "requestfailed");
        if (blocking.length > 0) expect(() => c.verify()).toThrow(/Zero-error guard/);
        else expect(() => c.verify()).not.toThrow();
      }),
    );
  });

  it("an exact-string entry matches only the identical message", async () => {
    await fc.assert(
      fc.property(
        message.filter((m) => m.length > 0),
        message,
        (allowed, seen) => {
          const entry: AllowedError = { kind: "console", pattern: allowed, reason: "fuzz" };
          const matched = matchesAllowed(entry, {
            kind: "console",
            message: seen,
            url: "http://x/",
          });
          expect(matched).toBe(allowed === seen);
        },
      ),
    );
  });

  it("an entry never silences a different kind", async () => {
    await fc.assert(
      fc.property(problem, (p) => {
        const other = p.kind === "console" ? "pageerror" : "console";
        const entry: AllowedError = { kind: other, pattern: /^[\s\S]*$/, reason: "fuzz" };
        expect(matchesAllowed(entry, p)).toBe(false);
      }),
    );
  });

  it("refuses every unanchored RegExp", async () => {
    await fc.assert(
      fc.property(message, (source) => {
        let re: RegExp;
        try {
          re = new RegExp(source);
        } catch {
          return;
        }
        const anchored =
          re.source.startsWith("^") && re.source.endsWith("$") && !re.source.endsWith("\\$");
        const check = () => validateAllowlist([{ kind: "console", pattern: re, reason: "fuzz" }]);
        if (anchored) expect(check).not.toThrow();
        else expect(check).toThrow();
      }),
    );
  });

  it("formats any batch of problems without throwing, within bounds", async () => {
    await fc.assert(
      fc.property(fc.array(problem, { maxLength: 120 }), (problems) => {
        const text = formatProblems(problems);
        expect(text.length).toBeLessThan(60_000);
      }),
    );
  });

  it("only Chrome's network echo lines are dropped from console errors", async () => {
    await fc.assert(
      fc.property(message, (text) => {
        if (isNetworkEcho(text)) expect(text.startsWith("Failed to load resource: ")).toBe(true);
        expect(isNetworkEcho(`x${text}`)).toBe(false);
      }),
    );
  });

  it("the request guard records exactly the 5xx answers", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.integer({ min: 100, max: 599 }), { maxLength: 30 }),
        async (statuses) => {
          const c = new ErrorCollector();
          let i = 0;
          const request = guardRequest(
            {
              get: async () => {
                const status = statuses[i++] ?? 200;
                return { status: () => status, url: () => "http://127.0.0.1/x" };
              },
            } as unknown as APIRequestContext,
            c,
          );
          for (const _ of statuses) await request.get("/x");
          expect(c.problems().length).toBe(statuses.filter((s) => s >= 500).length);
        },
      ),
    );
  });
});
