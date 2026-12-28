import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { classifySqlState, DbError, sqlStateOf } from "./errors";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

/**
 * Classification runs on every database failure, on whatever a driver threw, so it
 * must never throw itself, and it must never promote an arbitrary code into a
 * reason that would unmask the error's message.
 */

const CLASSIFIED = new Set(["23505", "23P01", "23503", "23502", "23514", "42501"]);

const nested = fc.letrec((tie) => ({
  node: fc.oneof(
    { depthSize: "small" },
    fc.anything(),
    fc.record(
      { code: fc.oneof(fc.string(), fc.anything()), cause: tie("node") },
      { requiredKeys: [] },
    ),
  ),
})).node;

describe("sqlStateOf (fuzz)", () => {
  it("never throws, and only ever returns a five-character SQLSTATE", () => {
    fc.assert(
      fc.property(nested, (value) => {
        const code = sqlStateOf(value);
        if (code !== undefined) expect(code).toMatch(/^[0-9A-Z]{5}$/);
      }),
    );
  });
});

describe("classifySqlState (fuzz)", () => {
  it("classifies exactly the listed codes", () => {
    fc.assert(
      fc.property(fc.string(), (code) => {
        expect(classifySqlState(code) !== undefined).toBe(CLASSIFIED.has(code));
      }),
    );
  });
});

describe("DbError.fromCause (fuzz)", () => {
  it("never throws, and a classified message never contains the driver's text", () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom(...CLASSIFIED),
        fc.string({ minLength: 4 }),
        (operation, code, secret) => {
          const cause = Object.assign(new Error(`SQL ${secret}`), { code });
          const error = DbError.fromCause(operation, { cause });
          expect(error.reason).toBeDefined();
          expect(error.message).not.toContain(secret);
        },
      ),
    );
  });

  it("never classifies a cause with no SQLSTATE in its chain", () => {
    fc.assert(
      fc.property(fc.anything({ withNullPrototype: true }), (cause) => {
        fc.pre(sqlStateOf(cause) === undefined);
        expect(DbError.fromCause("op", cause).reason).toBeUndefined();
      }),
    );
  });
});
