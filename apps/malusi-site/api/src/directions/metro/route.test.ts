import { describe, expect, it } from "vitest";
import { MAP, pointAt, roundedPath, routeOf } from "./route";

describe("metro routes", () => {
  it("gives every entry a stop inside the map, whatever the number of lines", () => {
    for (const lines of [1, 2, 5, 8]) {
      for (let index = 0; index < lines; index++) {
        const { stops } = routeOf(lines, index, 9);
        expect(stops).toHaveLength(9);
        for (const { x, y } of stops) {
          expect(x).toBeGreaterThan(0);
          expect(x).toBeLessThan(MAP.width);
          expect(y).toBeGreaterThan(0);
          expect(y).toBeLessThan(MAP.height);
        }
      }
    }
  });

  it("draws a line with no stops at all", () => {
    expect(routeOf(1, 0, 0).stops).toEqual([]);
  });

  it("walks a polyline and stops at its end", () => {
    const bend = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(pointAt(bend, 15)).toEqual({ x: 10, y: 5 });
    expect(pointAt(bend, 99)).toEqual({ x: 10, y: 10 });
    expect(roundedPath(bend, 2)).toBe("M0 0L8 0Q10 0 10 2L10 10");
  });
});
