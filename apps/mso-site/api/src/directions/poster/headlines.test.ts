import { services } from "@mso-site/core/content";
import { describe, expect, it } from "vitest";
import { headlines } from "./headlines";

describe("poster headlines", () => {
  it.each(services)("breaks the $name headline without changing its words", (service) => {
    const { wide, narrow } = headlines[service.slug];
    for (const lines of [wide, narrow]) {
      expect(lines.map((line) => line.text).join(" ")).toBe(service.headline);
    }
  });

  it("keeps every line inside the font's width axis", () => {
    const lines = Object.values(headlines).flatMap(({ wide, narrow }) => [...wide, ...narrow]);
    for (const { stretch } of lines) {
      expect(stretch).toBeGreaterThanOrEqual(62);
      expect(stretch).toBeLessThanOrEqual(125);
    }
  });
});
