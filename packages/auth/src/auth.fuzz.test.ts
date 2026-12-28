import * as fc from "fast-check";
import { Option, Redacted } from "effect";
import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, parseApiKey } from "./api-key-format";
import { readCredentials } from "./credentials";
import { Permissions, permissionsFor, roleFromClerk } from "./permissions";
import { safeRedirectPath } from "./redirect";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/** Strings a header can actually carry: visible ASCII, spaces and tabs. */
const headerValue = fc.stringMatching(/^[\t\x20-\x7E]{0,200}$/);

describe("credential parsing", () => {
  it("never throws, and an API key token is always non-empty and trimmed", async () => {
    await fc.assert(
      fc.property(headerValue, headerValue, headerValue, (authorization, apiKey, cookie) => {
        const headers = new Headers();
        if (authorization !== "") headers.set("authorization", authorization);
        if (apiKey !== "") headers.set("x-api-key", apiKey);
        if (cookie !== "") headers.set("cookie", cookie);
        const result = readCredentials(headers);
        if (result.kind === "api_key") {
          expect(result.token).not.toBe("");
          expect(result.token.trim()).toBe(result.token);
        }
      }),
    );
  });
});

describe("permission claims", () => {
  it("only ever yield permissions from the vocabulary, whatever Clerk sends", async () => {
    await fc.assert(
      fc.property(
        fc.option(fc.string(), { nil: undefined }),
        fc.array(fc.oneof(fc.string(), fc.constantFrom(...Permissions.map((p) => `org:${p}`)))),
        (role, claims) => {
          const granted = permissionsFor(roleFromClerk(role), claims);
          for (const permission of granted) expect(Permissions).toContain(permission);
          expect(new Set(granted).size).toBe(granted.length);
        },
      ),
    );
  });
});

describe("API key format", () => {
  it("parses every generated key and rejects any single-character mutation of one", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("live" as const, "test" as const),
        fc.nat(),
        fc.string({ minLength: 1, maxLength: 1 }),
        (environment, position, insertion) => {
          const generated = generateApiKey(environment);
          // Redacted: printing or logging the value never shows the key.
          expect(String(generated.secret)).not.toContain("mso_");
          expect(JSON.stringify({ secret: generated.secret })).not.toContain("mso_");
          const token = Redacted.value(generated.secret);
          expect(Option.isSome(parseApiKey(token))).toBe(true);
          expect(token.endsWith(generated.lastFour)).toBe(true);
          const index = position % (token.length + 1);
          expect(
            Option.isNone(parseApiKey(token.slice(0, index) + insertion + token.slice(index))),
          ).toBe(true);
          expect(Option.isNone(parseApiKey(token.slice(0, -1)))).toBe(true);
          expect(Option.isNone(parseApiKey(`${token}\n`))).toBe(true);
          expect(Option.isNone(parseApiKey(` ${token}`))).toBe(true);
        },
      ),
    );
  });

  it("never parses arbitrary strings that are not exactly the format", async () => {
    await fc.assert(
      fc.property(fc.string({ maxLength: 80 }), (candidate) => {
        const parsed = parseApiKey(candidate);
        if (Option.isSome(parsed)) {
          expect(candidate).toMatch(/^mso_(live|test)_[A-Za-z0-9_-]{43}$/);
        }
      }),
    );
  });

  it("hashes deterministically and the pepper always changes the digest", async () => {
    await fc.assert(
      fc.property(fc.string(), fc.string({ minLength: 1 }), (token, pepper) => {
        const plain = hashApiKey(token, Option.none());
        expect(hashApiKey(token, Option.none())).toBe(plain);
        expect(plain).toMatch(/^[0-9a-f]{64}$/);
        expect(hashApiKey(token, Option.some(Redacted.make(pepper)))).not.toBe(plain);
      }),
    );
  });
});

describe("redirects", () => {
  /** Paths assembled from the characters that matter: slashes, dots and their encodings. */
  const tricky = fc
    .array(
      fc.constantFrom(
        "/",
        "\\",
        ".",
        "..",
        "%2e",
        "%2E",
        "%2f",
        "%2F",
        "%5c",
        "%5C",
        "evil.com",
        "a",
        "?",
        "#",
        "@",
        ":",
      ),
      { minLength: 1, maxLength: 10 },
    )
    .map((parts) => parts.join(""));

  /** `/<dot segments><separator>evil.com`: the shape that collapses to `//evil.com`. */
  const dotted = fc
    .tuple(
      fc.array(fc.constantFrom(".", "..", "%2e", "%2E", "%2e%2e", ".%2e", "a"), { maxLength: 4 }),
      fc.constantFrom("//", "/\\", "/%2f", "/%2F", "/%5c", "/%5C"),
    )
    .map(([segments, separator]) => `/${segments.join("/")}${separator}evil.com`);

  it("only ever return a same-origin absolute path", async () => {
    await fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.webUrl(),
          tricky,
          dotted,
          dotted.map((path) => `https://app.example${path}`),
          tricky.map((path) => `/${path}`),
          tricky.map((path) => `https://app.example/${path}`),
          fc.constantFrom(
            "//evil.com",
            "/\\evil.com",
            "/%2F%2Fevil.com",
            "https://evil.com",
            "javascript:alert(1)",
          ),
          fc.string().map((s) => `/${s}`),
          fc.string().map((s) => `//${s}`),
        ),
        (candidate) => {
          const result = safeRedirectPath(candidate, "/fallback", {
            origin: "https://app.example",
          });
          expect(result.startsWith("/")).toBe(true);
          expect(result.startsWith("//")).toBe(false);
          expect(result).not.toMatch(/\\/);
          expect(new URL(result, "https://app.example").origin).toBe("https://app.example");
          // Following the redirect again must land on the same path: no second hop.
          expect(new URL(new URL(result, "https://app.example").href).origin).toBe(
            "https://app.example",
          );
        },
      ),
    );
  });
});
