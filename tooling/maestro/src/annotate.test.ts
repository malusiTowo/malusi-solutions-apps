import { describe, expect, it } from "vitest";
import { errorAnnotation, escapeData, escapeProperty } from "./annotate";

describe("annotations", () => {
  it("cannot be broken out of with a newline", () => {
    const line = errorAnnotation({
      file: "a.yaml",
      line: 3,
      message: "bad\n::add-mask::secret\r\n100%",
    });
    expect(line).toBe(
      "::error file=a.yaml,line=3,title=Maestro Flow::bad%0A::add-mask::secret%0D%0A100%25",
    );
    expect(line).not.toMatch(/[\r\n]/);
  });

  it("escapes property separators in file names", () => {
    expect(escapeProperty("a,b:c%")).toBe("a%2Cb%3Ac%25");
    expect(escapeData("a,b:c")).toBe("a,b:c");
  });
});
