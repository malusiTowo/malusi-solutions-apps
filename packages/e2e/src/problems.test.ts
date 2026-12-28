import { describe, expect, it } from "vitest";
import {
  E2EProblemsError,
  ErrorCollector,
  formatProblems,
  InvalidAllowlistError,
  isNetworkEcho,
  matchesAllowed,
  validateAllowlist,
  type AllowedError,
  type Problem,
} from "./problems";
import { guardRequest } from "./request-guard";
import type { APIRequestContext } from "@playwright/test";

const consoleError = (message: string, url = "http://127.0.0.1:3100/"): Problem => ({
  kind: "console",
  message,
  url,
});

describe("validateAllowlist", () => {
  const entry = (over: Partial<AllowedError>): AllowedError => ({
    kind: "console",
    pattern: "x",
    reason: "because",
    ...over,
  });

  it("defaults to empty and accepts exact strings and anchored RegExps", () => {
    expect(() => new ErrorCollector()).not.toThrow();
    expect(() =>
      validateAllowlist([entry({}), entry({ pattern: /^a+$/, url: /^http:\/\/x$/ })]),
    ).not.toThrow();
  });

  it.each([
    ["an unanchored RegExp", entry({ pattern: /boom/ })],
    ["a start-only anchor", entry({ pattern: /^boom/ })],
    ["an escaped dollar", entry({ pattern: /^boom\$/ })],
    ["a global RegExp", entry({ pattern: /^boom$/g })],
    ["a sticky RegExp", entry({ pattern: /^boom$/y })],
    ["an unanchored URL", entry({ url: /example/ })],
    ["an empty pattern", entry({ pattern: "" })],
    ["a blank reason", entry({ reason: "   " })],
    ["a missing reason", { kind: "console", pattern: "x" } as unknown as AllowedError],
    ["an unknown kind", entry({ kind: "warning" as AllowedError["kind"] })],
  ])("rejects %s", (_, bad) => {
    expect(() => validateAllowlist([bad])).toThrow(InvalidAllowlistError);
  });

  it("explains the Playwright tuple pitfall when handed a single entry", () => {
    expect(() => validateAllowlist(entry({}) as unknown as AllowedError[])).toThrow(/allowErrors/);
  });
});

describe("matchesAllowed", () => {
  it("matches the exact text only, never a substring", () => {
    const allow: AllowedError = { kind: "console", pattern: "boom", reason: "r" };
    expect(matchesAllowed(allow, consoleError("boom"))).toBe(true);
    expect(matchesAllowed(allow, consoleError("boom!"))).toBe(false);
    expect(matchesAllowed(allow, consoleError("a boom"))).toBe(false);
  });

  it("requires the same kind", () => {
    const allow: AllowedError = { kind: "pageerror", pattern: "boom", reason: "r" };
    expect(matchesAllowed(allow, consoleError("boom"))).toBe(false);
  });

  it("matches http problems on the status code", () => {
    const allow: AllowedError = { kind: "http", pattern: /^50[23]$/, reason: "r" };
    const http = (status: number): Problem => ({
      kind: "http",
      status,
      method: "GET",
      url: "http://x/a",
    });
    expect(matchesAllowed(allow, http(503))).toBe(true);
    expect(matchesAllowed(allow, http(500))).toBe(false);
  });

  it("scopes by full URL or exact path", () => {
    const allow = (url: string | RegExp): AllowedError => ({
      kind: "console",
      pattern: "boom",
      url,
      reason: "r",
    });
    const p = consoleError("boom", "http://127.0.0.1:3100/missing?x=1");
    expect(matchesAllowed(allow("/missing?x=1"), p)).toBe(true);
    expect(matchesAllowed(allow("http://127.0.0.1:3100/missing?x=1"), p)).toBe(true);
    expect(matchesAllowed(allow("/missing"), p)).toBe(false);
    expect(matchesAllowed(allow(/^http:\/\/127\.0\.0\.1:\d+\/missing\?x=1$/), p)).toBe(true);
    expect(matchesAllowed(allow("/missing"), consoleError("boom", "not a url"))).toBe(false);
  });
});

describe("isNetworkEcho", () => {
  it.each([
    "Failed to load resource: net::ERR_FAILED",
    "Failed to load resource: net::ERR_BLOCKED_BY_CLIENT",
    "Failed to load resource: the server responded with a status of 500 (Internal Server Error)",
    "Failed to load resource: the server responded with a status of 503 ()",
  ])("treats %j as an echo of a recorded network problem", (text) => {
    expect(isNetworkEcho(text)).toBe(true);
  });

  it.each([
    "Failed to load resource: the server responded with a status of 404 (Not Found)",
    "Failed to load resource: the server responded with a status of 5000",
    "Uncaught Error: Failed to load resource: net::ERR_FAILED",
    "TypeError: x is undefined",
  ])("keeps %j as a console error", (text) => {
    expect(isNetworkEcho(text)).toBe(false);
  });
});

describe("ErrorCollector", () => {
  it("passes when nothing was recorded", () => {
    expect(() => new ErrorCollector().verify()).not.toThrow();
  });

  it("fails on each blocking kind and lists the details", () => {
    const c = new ErrorCollector();
    c.record({ kind: "pageerror", message: "Uncaught boom", url: "http://x/a" });
    c.record(consoleError("console boom"));
    c.record({ kind: "http", status: 502, method: "POST", url: "http://x/api" });
    expect(() => c.verify()).toThrow(E2EProblemsError);
    try {
      c.verify();
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("3 unexpected problems");
      expect(message).toContain("uncaught page error: Uncaught boom");
      expect(message).toContain("console.error: console boom");
      expect(message).toContain("HTTP 502 from POST http://x/api");
    }
  });

  it("reports failed requests without failing, unless configured", () => {
    const failed: Problem = {
      kind: "requestfailed",
      failure: "net::ERR_FAILED",
      method: "GET",
      url: "http://x/a",
    };
    const lenient = new ErrorCollector();
    lenient.record(failed);
    expect(() => lenient.verify()).not.toThrow();
    expect(lenient.snapshot().reported).toEqual([failed]);

    const strict = new ErrorCollector({ failOnRequestFailed: true });
    strict.record(failed);
    expect(() => strict.verify()).toThrow(/request failed \(net::ERR_FAILED\)/);
  });

  it("lets an allowlisted problem through and records the reason", () => {
    const c = new ErrorCollector({
      allowedErrors: [{ kind: "console", pattern: "noise", reason: "vendor noise" }],
    });
    c.record(consoleError("noise"));
    expect(() => c.verify()).not.toThrow();
    expect(c.snapshot().allowed).toEqual([
      { problem: consoleError("noise"), reason: "vendor noise" },
    ]);
    c.record(consoleError("real bug"));
    expect(() => c.verify()).toThrow(/real bug/);
  });

  it("rejects a bad allowlist at construction", () => {
    expect(
      () => new ErrorCollector({ allowedErrors: [{ kind: "console", pattern: /x/, reason: "r" }] }),
    ).toThrow(InvalidAllowlistError);
  });

  it("can be reset", () => {
    const c = new ErrorCollector();
    c.record(consoleError("boom"));
    c.reset();
    expect(c.problems()).toEqual([]);
  });
});

describe("formatProblems", () => {
  it("bounds huge messages and long lists", () => {
    const many = Array.from({ length: 80 }, (_, i) => consoleError(`${i}:${"x".repeat(5_000)}`));
    const text = formatProblems(many);
    expect(text).toContain("80 unexpected problems");
    expect(text).toContain("…and 30 more");
    expect(text.length).toBeLessThan(40_000);
  });
});

describe("guardRequest", () => {
  const fakeRequest = (status: number) => {
    const response = { status: () => status, url: () => "http://127.0.0.1:3100/api" };
    return {
      get: async () => response,
      post: async () => response,
      fetch: async () => response,
      dispose: async () => undefined,
      storageState: async () => ({ cookies: [], origins: [] }),
    } as unknown as APIRequestContext;
  };

  it("records 5xx answers with their method", async () => {
    const c = new ErrorCollector();
    const request = guardRequest(fakeRequest(503), c);
    await request.post("/api");
    await request.fetch("/api", { method: "patch" });
    expect(c.problems()).toEqual([
      { kind: "http", status: 503, method: "POST", url: "http://127.0.0.1:3100/api" },
      { kind: "http", status: 503, method: "PATCH", url: "http://127.0.0.1:3100/api" },
    ]);
  });

  it("ignores everything below 500, including GraphQL errors on 200", async () => {
    const c = new ErrorCollector();
    for (const status of [200, 204, 301, 400, 404, 499])
      await guardRequest(fakeRequest(status), c).get("/");
    expect(c.problems()).toEqual([]);
  });

  it("passes other members through untouched", async () => {
    const request = guardRequest(fakeRequest(200), new ErrorCollector());
    await expect(request.storageState()).resolves.toEqual({ cookies: [], origins: [] });
  });
});
