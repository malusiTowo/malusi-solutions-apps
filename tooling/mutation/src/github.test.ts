import { describe, expect, it } from "vitest";
import { escapeWorkflowCommandData } from "./github";

describe("escapeWorkflowCommandData", () => {
  it("encodes the characters the runner treats as command syntax", () => {
    expect(escapeWorkflowCommandData("50%\r\n::error::x")).toBe("50%25%0D%0A::error::x");
  });

  it("keeps a message on a single line whatever it contains", () => {
    expect(escapeWorkflowCommandData("a\nb\rc")).not.toMatch(/[\r\n]/);
  });
});
