import { Either } from "effect";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Locales } from "../content/locales";
import { makeLead } from "./leads";
import { MESSAGE_MAX_LENGTH } from "./limits";
import { decodeSubmission } from "./submission";
import { validRequest } from "./testing";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const text = fc.string({ unit: "binary", maxLength: 300 });
const hostile = fc.constantFrom(
  "\r\nBcc: victim@example.com",
  "\n",
  "\u0000",
  "\u2028",
  "\u202e",
  ",other@example.com",
  "<script>alert(1)</script>",
  "=HYPERLINK(1)",
);
const spliced = fc
  .tuple(text, hostile, text)
  .map(([before, middle, after]) => before + middle + after);
const anything = fc.oneof(text, spliced, fc.anything());

describe("decodeSubmission", () => {
  it("never throws, whatever arrives", async () => {
    await fc.assert(
      fc.property(fc.anything(), (input) => {
        decodeSubmission(input);
      }),
    );
  });

  it("accepts nothing that could break out of an email header or a database column", async () => {
    await fc.assert(
      fc.property(anything, anything, anything, anything, (name, email, company, message) => {
        const result = decodeSubmission({ ...validRequest(), name, email, company, message });
        if (Either.isLeft(result)) return;
        const lead = result.right;
        for (const line of [lead.name, lead.email, lead.company]) {
          expect(line).not.toMatch(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u);
        }
        expect(lead.email).toMatch(/^[^\s@,<>"]+@[^\s@,<>"]+$/);
        expect(lead.message).not.toContain("\u0000");
        expect(lead.message.length).toBeLessThanOrEqual(MESSAGE_MAX_LENGTH);
        expect(lead.message.trim()).toBe(lead.message);
        expect(lead.message).not.toBe("");
      }),
    );
  });

  it("refuses a value of the wrong type in any field", async () => {
    const wrong = fc.oneof(
      fc.integer(),
      fc.array(fc.string()),
      fc.dictionary(fc.string(), fc.string()),
      fc.constant(null),
    );
    const field = fc.constantFrom(
      "name",
      "email",
      "company",
      "service",
      "budget",
      "message",
      "consent",
      "locale",
    );
    await fc.assert(
      fc.property(field, wrong, (key, value) => {
        const result = decodeSubmission({ ...validRequest(), [key]: value });
        expect(Either.isLeft(result)).toBe(true);
        if (key === "locale") return;
        expect(Either.getLeft(result)).toMatchObject({ value: { [key]: expect.any(String) } });
      }),
    );
  });

  it("accepts only known locale codes when one is sent", async () => {
    await fc.assert(
      fc.property(fc.constantFrom(...Locales), (locale) => {
        const result = decodeSubmission({ ...validRequest(), locale });
        expect(Either.isRight(result)).toBe(true);
        if (Either.isRight(result)) expect(result.right.locale).toBe(locale);
      }),
    );
  });

  it("never keeps a stored locale outside the known set", async () => {
    const details = {
      name: "a",
      email: "a@b.co",
      company: "",
      service: "" as const,
      budget: "" as const,
      message: "ok",
      consent: true as const,
    };
    await fc.assert(
      fc.property(fc.anything(), (locale) => {
        expect(Locales).toContain(
          makeLead(details, "00000000-0000-4000-8000-000000000001", new Date(0), locale).locale,
        );
      }),
    );
  });

  it("refuses any extra field", async () => {
    const known = new Set([...Object.keys(validRequest()), "challenge", "locale"]);
    await fc.assert(
      fc.property(
        fc.string().filter((key) => !known.has(key)),
        fc.jsonValue(),
        (key, value) => {
          const input = JSON.parse(
            `${JSON.stringify(validRequest()).slice(0, -1)},${JSON.stringify(key)}:${JSON.stringify(value)}}`,
          ) as unknown;
          expect(Either.isLeft(decodeSubmission(input))).toBe(true);
        },
      ),
    );
  });

  it("checks an address in linear time", () => {
    const started = performance.now();
    for (const email of [
      `${"a".repeat(30_000)}@`,
      `a@${"a-".repeat(15_000)}`,
      `a@${"a.".repeat(15_000)}`,
    ]) {
      expect(Either.isLeft(decodeSubmission({ ...validRequest(), email }))).toBe(true);
    }
    expect(performance.now() - started).toBeLessThan(500);
  });
});
