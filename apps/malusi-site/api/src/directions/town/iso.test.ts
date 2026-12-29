import { describe, expect, it } from "vitest";
import { BLOCK, blockAt, boxSides, planFor, project } from "./iso";

describe("town plan", () => {
  it("has a separate block for every category, all on the slab", () => {
    for (let count = 1; count <= 14; count++) {
      const plan = planFor(count);
      const corners = new Set<string>();
      for (let index = 0; index < count; index++) {
        const { x, y } = blockAt(plan, index);
        corners.add(`${x},${y}`);
        expect(x + BLOCK).toBeLessThan(plan.width);
        expect(y + BLOCK).toBeLessThan(plan.depth);
      }
      expect(corners.size).toBe(count);
    }
  });
});

describe("projection", () => {
  it("puts x to the right, y to the left and z up", () => {
    expect(project([1, 0, 0]).x).toBeGreaterThan(0);
    expect(project([0, 1, 0]).x).toBeLessThan(0);
    expect(project([0, 0, 1])).toEqual({ x: 0, y: -40 });
  });

  it("closes a box where its sides meet", () => {
    const { left, right } = boxSides([0, 0, 0], [2, 1, 1]);
    const { x, y } = project([2, 1, 0]);
    expect(left).toContain(`${x} ${y}`);
    expect(right).toContain(`${x} ${y}`);
  });
});
