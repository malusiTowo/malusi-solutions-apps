import { describe, expect, it } from "vitest";
import { createPit, type Pit } from "./pit";
import { toys } from "./toys";

const settle = (pit: Pit): number => {
  let seconds = 0;
  while (!pit.settled() && seconds < 60) {
    for (let frame = 0; frame < 60; frame += 1) pit.advance(1000 / 60);
    seconds += 1;
  }
  return seconds;
};

describe.each([
  ["desktop", 480, 560, toys],
  ["a phone", 350, 320, toys],
  ["the closing tile", 480, 400, toys.slice(0, 6)],
])("the pit on %s", (_, width, height, pile) => {
  it("comes to rest, with every toy inside", () => {
    const pit = createPit(pile, width, height);
    expect(settle(pit)).toBeLessThan(20);
    for (const { x, y, origin } of pit.poses()) {
      expect(x + origin.x).toBeGreaterThan(0);
      expect(x + origin.x).toBeLessThan(width);
      expect(y + origin.y).toBeGreaterThan(0);
      expect(y + origin.y).toBeLessThan(height);
    }
    pit.destroy();
  });

  it("keeps a toy inside however hard it is thrown", () => {
    const pit = createPit(pile, width, height);
    settle(pit);
    const { x, y, origin } = pit.poses()[1] ?? pit.poses()[0]!;
    pit.grab(1, x + origin.x, y + origin.y);
    expect(pit.settled()).toBe(false);
    for (const target of [-9999, 9999, -9999]) {
      pit.drag(target, -9999);
      pit.advance(50);
    }
    pit.release();
    expect(settle(pit)).toBeLessThan(30);
    const thrown = pit.poses()[1]!;
    expect(thrown.x + thrown.origin.x).toBeGreaterThan(0);
    expect(thrown.x + thrown.origin.x).toBeLessThan(width);
    pit.destroy();
  });
});

it("can start from a pile that has already settled, and leaves it where it was", () => {
  const recorded = createPit(toys, 480, 560);
  settle(recorded);
  const live = createPit(toys, 480, 560, recorded.poses());
  for (const [index, pose] of live.poses().entries()) {
    const before = recorded.poses()[index]!;
    expect(pose.x).toBeCloseTo(before.x);
    expect(pose.y).toBeCloseTo(before.y);
    expect(pose.angle).toBeCloseTo(before.angle);
  }
  settle(live);
  for (const [index, pose] of live.poses().entries()) {
    const before = recorded.poses()[index]!;
    expect(Math.hypot(pose.x - before.x, pose.y - before.y)).toBeLessThan(12);
  }
});
