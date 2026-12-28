import { describe, expect, it } from "vitest";
import { readCredentials } from "./credentials";

const headers = (init: Record<string, string>) => new Headers(init);

describe("readCredentials", () => {
  it("finds nothing in an empty request", () => {
    expect(readCredentials(headers({}))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ authorization: "" }))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ authorization: " \t " }))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ "x-api-key": "  " }))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ cookie: "theme=dark" }))).toEqual({ kind: "none" });
  });

  it("reads a bearer JWT or the session cookie as a session", () => {
    expect(readCredentials(headers({ authorization: "Bearer a.b.c" }))).toEqual({
      kind: "session",
    });
    expect(readCredentials(headers({ authorization: "bearer a.b.c" }))).toEqual({
      kind: "session",
    });
    expect(readCredentials(headers({ cookie: "a=1; __session=a.b.c" }))).toEqual({
      kind: "session",
    });
    expect(readCredentials(headers({ cookie: "__session_Ab1-x=a.b.c" }))).toEqual({
      kind: "session",
    });
  });

  it("treats Clerk's signed-out marker __client_uat=0 as no session", () => {
    expect(readCredentials(headers({ cookie: "__client_uat=0" }))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ cookie: "__client_uat_Ab1=0; theme=dark" }))).toEqual({
      kind: "none",
    });
    expect(readCredentials(headers({ cookie: "__session=a.b.c; __client_uat=0" }))).toEqual({
      kind: "none",
    });
    expect(readCredentials(headers({ cookie: "__session=" }))).toEqual({ kind: "none" });
    expect(readCredentials(headers({ cookie: "__client_uat=1735388400" }))).toEqual({
      kind: "session",
    });
    expect(
      readCredentials(headers({ cookie: "__session=a.b.c; __client_uat=1735388400" })),
    ).toEqual({
      kind: "session",
    });
  });

  it("reads an API key from either header", () => {
    expect(readCredentials(headers({ "x-api-key": "mso_live_k" }))).toEqual({
      kind: "api_key",
      token: "mso_live_k",
    });
    expect(readCredentials(headers({ authorization: "Bearer mso_test_k" }))).toEqual({
      kind: "api_key",
      token: "mso_test_k",
    });
  });

  it("refuses Bearer with no token, other schemes, and two credentials at once", () => {
    expect(readCredentials(headers({ authorization: "Bearer" }))).toEqual({
      kind: "malformed",
      reason: "empty_bearer",
    });
    expect(readCredentials(headers({ authorization: "Bearer    " }))).toEqual({
      kind: "malformed",
      reason: "empty_bearer",
    });
    expect(readCredentials(headers({ authorization: "Basic dXNlcjpwYXNz" }))).toEqual({
      kind: "malformed",
      reason: "unsupported_scheme",
    });
    expect(
      readCredentials(headers({ authorization: "Bearer a.b.c", "x-api-key": "mso_live_k" })),
    ).toEqual({ kind: "malformed", reason: "ambiguous" });
  });

  it("passes injection strings through as opaque tokens, never interpreting them", () => {
    for (const token of [
      "' OR 1=1 --",
      "mso_live_'; drop table api_keys; --",
      "{ __schema { types { name } } }",
    ]) {
      const result = readCredentials(headers({ "x-api-key": token }));
      expect(result).toEqual({ kind: "api_key", token });
    }
  });
});
