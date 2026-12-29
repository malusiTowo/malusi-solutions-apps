import { describe, expect, it } from "vitest";
import { cancelBars, rosette, shading } from "./engrave";

const numbers = (path: string) => (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe("engraving", () => {
  it("keeps a rosette inside its radius, whichever one is asked for", () => {
    for (const index of [0, 1, 4, 5, 23]) {
      const path = rosette(index);
      expect(Math.max(...numbers(path).map(Math.abs))).toBeLessThanOrEqual(100);
      expect(numbers(path).slice(0, 2)).toEqual(numbers(path).slice(-2));
    }
    expect(rosette(0)).not.toBe(rosette(1));
  });

  it("shades inside its box, line after line", () => {
    const ys = numbers(shading(50, 200, 20)).filter((_, index) => index % 3 === 1);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
    expect(Math.max(...ys)).toBeLessThanOrEqual(200);
  });

  it("draws one path per cancel bar", () => {
    expect(cancelBars(200, 4).match(/M/g)).toHaveLength(4);
  });
});
