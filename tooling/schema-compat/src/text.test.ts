import { describe, expect, it } from "vitest";
import { oneLine } from "./text";

describe("oneLine", () => {
  it.each([
    ["LF", "a\n::error::x", "a\\n::error::x"],
    ["CR", "a\r::error::x", "a\\r::error::x"],
    ["CRLF", "a\r\n::error::x", "a\\r\\n::error::x"],
    ["NEL", "a\u0085::error::x", "a\\u0085::error::x"],
    ["LINE SEPARATOR", "a\u2028::error::x", "a\\u2028::error::x"],
    ["PARAGRAPH SEPARATOR", "a\u2029::error::x", "a\\u2029::error::x"],
  ])("escapes %s", (_, input, expected) => {
    expect(oneLine(input)).toBe(expected);
  });

  it("leaves other text, including unicode, alone", () => {
    expect(oneLine("日曜日 — 🗓️ \t tab")).toBe("日曜日 — 🗓️ \t tab");
  });
});
