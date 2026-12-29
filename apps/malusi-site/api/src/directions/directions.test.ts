import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import {
  type Direction,
  directionOf,
  directions,
  neighbour,
  numberOf,
  switchDirection,
} from "./directions";
import { switcherMachine } from "./switcher.machine";

describe("directions", () => {
  it("offers eleven, without the two that were rejected", () => {
    expect(directions).toHaveLength(11);
    expect(directionOf("/prototype/editorial")).toBeUndefined();
    expect(directionOf("/prototype/gallery")).toBeUndefined();
  });

  it("steps through every direction and wraps at both ends", () => {
    let at: Direction = directions[0];
    for (const expected of [...directions.slice(1), directions[0]]) {
      at = neighbour(at, 1);
      expect(at).toBe(expected);
    }
    expect(neighbour(directions[0], -1)).toBe("playful");
    expect(numberOf("playful")).toBe(11);
  });
});

describe("switchDirection", () => {
  it("keeps the current page", () => {
    expect(switchDirection("/prototype/metro", "crate")).toBe("/prototype/crate");
    expect(switchDirection("/prototype/metro/photography", "playful")).toBe(
      "/prototype/playful/photography",
    );
  });

  it("goes to the direction's home from the index", () => {
    expect(switchDirection("/prototype", "crate")).toBe("/prototype/crate");
    expect(directionOf("/prototype")).toBeUndefined();
    expect(directionOf("/prototype/nope")).toBeUndefined();
  });
});

describe("switcherMachine", () => {
  const start = () => createActor(switcherMachine, { input: { current: "metro" } }).start();

  it("only moves `current` once navigation lands", () => {
    const actor = start();
    actor.send({ type: "SWITCH", to: "crate" });
    expect(actor.getSnapshot().matches({ navigation: "switching" })).toBe(true);
    expect(actor.getSnapshot().context).toEqual({ current: "metro", target: "crate" });
    actor.send({ type: "ARRIVED", at: "crate" });
    expect(actor.getSnapshot().matches({ navigation: "settled" })).toBe(true);
    expect(actor.getSnapshot().context).toEqual({ current: "crate", target: undefined });
  });

  it("ignores a switch to the direction already shown", () => {
    const actor = start();
    actor.send({ type: "SWITCH", to: "metro" });
    expect(actor.getSnapshot().matches({ navigation: "settled" })).toBe(true);
  });

  it("closes the picker when a direction is chosen, even the current one", () => {
    const actor = start();
    actor.send({ type: "TOGGLE_PICKER" });
    expect(actor.getSnapshot().matches({ picker: "open" })).toBe(true);
    actor.send({ type: "SWITCH", to: "metro" });
    expect(actor.getSnapshot().matches({ picker: "closed" })).toBe(true);
  });
});
