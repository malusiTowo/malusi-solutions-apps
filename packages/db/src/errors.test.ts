import { describe, expect, it } from "vitest";
import { classifySqlState, DbError, sqlStateOf } from "./errors";

/** Shapes the real drivers throw, reduced to the fields classification reads. */
const neonDbError = (code: string) => Object.assign(new Error("duplicate key value"), { code });
const drizzleQueryError = (cause: unknown) =>
  Object.assign(new Error('Failed query: insert into "users" ("clerk_id") values ($1)'), {
    query: 'insert into "users" ("clerk_id") values ($1)',
    params: ["user_secret"],
    cause,
  });

describe("sqlStateOf", () => {
  it("reads the code off a driver error", () => {
    expect(sqlStateOf(neonDbError("23505"))).toBe("23505");
  });

  it("unwraps drizzle's DrizzleQueryError to the driver error inside", () => {
    expect(sqlStateOf(drizzleQueryError(neonDbError("23503")))).toBe("23503");
  });

  it("follows a deeper chain, as when an Effect wraps the drizzle error", () => {
    const wrapped = new Error("outer", { cause: drizzleQueryError(neonDbError("42501")) });
    expect(sqlStateOf(wrapped)).toBe("42501");
  });

  it("ignores Node's own error codes", () => {
    expect(sqlStateOf(Object.assign(new Error("reset"), { code: "ECONNRESET" }))).toBeUndefined();
    expect(sqlStateOf(Object.assign(new Error("dns"), { code: "ENOTFOUND" }))).toBeUndefined();
  });

  it("ignores non-string codes", () => {
    expect(sqlStateOf({ code: 23505 })).toBeUndefined();
  });

  it("terminates on a cyclic cause chain", () => {
    const a: { cause?: unknown } = {};
    const b = { cause: a };
    a.cause = b;
    expect(sqlStateOf(a)).toBeUndefined();
  });

  it("survives a throwing getter", () => {
    const hostile = {
      get code(): string {
        throw new Error("boom");
      },
      cause: neonDbError("23505"),
    };
    expect(sqlStateOf(hostile)).toBe("23505");
  });

  it("gives up past the depth bound rather than walking an unbounded chain", () => {
    let chain: unknown = neonDbError("23505");
    for (let i = 0; i < 20; i++) chain = { cause: chain };
    expect(sqlStateOf(chain)).toBeUndefined();
  });

  it("returns undefined for primitives", () => {
    for (const value of [undefined, null, "23505", 23505, true]) {
      expect(sqlStateOf(value)).toBeUndefined();
    }
  });
});

describe("classifySqlState", () => {
  it.each([
    ["23505", "conflict"],
    ["23P01", "conflict"],
    ["23503", "invalid_request"],
    ["23502", "invalid_request"],
    ["23514", "invalid_request"],
    ["42501", "forbidden"],
  ])("maps %s to %s", (code, reason) => {
    expect(classifySqlState(code)).toBe(reason);
  });

  it.each([
    ["08006", "connection failure"],
    ["40001", "serialization failure"],
    ["42601", "syntax error"],
    ["57014", "query canceled"],
    ["XX000", "internal error"],
  ])("leaves %s (%s) unclassified", (code) => {
    expect(classifySqlState(code)).toBeUndefined();
  });

  it("does not classify keys that only exist on Object.prototype", () => {
    for (const key of ["constructor", "toString", "__proto__"]) {
      expect(classifySqlState(key)).toBeUndefined();
    }
  });
});

describe("DbError", () => {
  it("classifies a wrapped unique violation as conflict", () => {
    const error = DbError.fromCause("user.create", drizzleQueryError(neonDbError("23505")));
    expect(error.reason).toBe("conflict");
    expect(error.operation).toBe("user.create");
  });

  it("gives a classified error a fixed message that quotes nothing from the driver", () => {
    const error = DbError.fromCause("user.create", drizzleQueryError(neonDbError("23505")));
    expect(error.message).toBe("The request conflicts with existing data");
    expect(error.message).not.toMatch(/insert|users|clerk|user_secret|\$1/);
  });

  it("keeps the original cause for server-side logs", () => {
    const cause = drizzleQueryError(neonDbError("23505"));
    expect(DbError.fromCause("user.create", cause).cause).toBe(cause);
  });

  it("leaves an unclassified failure without a reason", () => {
    const error = DbError.fromCause("habit.list", new Error("connection refused"));
    expect(error.reason).toBeUndefined();
    expect("reason" in error).toBe(false);
  });

  it("builds not_found for a required row", () => {
    const error = DbError.notFound("habit.get");
    expect(error).toMatchObject({ _tag: "DbError", reason: "not_found", message: "Not found" });
  });
});
