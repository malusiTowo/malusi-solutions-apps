import { describe, expect, it } from "vitest";
import { jsLiteral } from "./index";

describe("jsLiteral", () => {
  it("cannot close the surrounding <script> or break a line", () => {
    const literal = jsLiteral("</script><script>alert(1)</script>\u2028\u2029");
    expect(literal).not.toMatch(/[<>/\u2028\u2029]/);
    expect(JSON.parse(literal)).toBe("</script><script>alert(1)</script>\u2028\u2029");
  });
});
