import { describe, expect, it } from "vitest";
import { HOURS, hourOf, nextHour, ridge, SCENE } from "./land";

describe("daylight landscape", () => {
  it("draws the same ridge every time and keeps it inside the scene", () => {
    const options = { base: 700, rise: 200, sharp: true };
    const first = ridge(3, options);
    expect(first.path).toBe(ridge(3, options).path);
    expect(first.path).not.toBe(ridge(4, options).path);
    for (let x = 0; x <= SCENE.width; x += 50) {
      expect(first.at(x)).toBeLessThanOrEqual(700);
      expect(first.at(x)).toBeGreaterThanOrEqual(500);
    }
  });

  it("runs from morning to night for any number of categories", () => {
    expect([0, 1, 2, 3, 4].map((index) => hourOf(index, 5))).toEqual([2, 3, 4, 5, 6]);
    expect(hourOf(0, 1)).toBeLessThanOrEqual(HOURS);
    const nine = Array.from({ length: 9 }, (_, index) => hourOf(index, 9));
    expect(nine).toEqual([...nine].sort((a, b) => a - b));
    expect(nextHour(HOURS)).toBe(1);
  });
});
