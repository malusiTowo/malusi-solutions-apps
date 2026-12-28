import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { directionOf, switchDirection } from "./directions";
import { switcherMachine } from "./switcher.machine";

describe("switchDirection", () => {
  it("keeps the current page", () => {
    expect(switchDirection("/prototype/editorial", "gallery")).toBe("/prototype/gallery");
    expect(switchDirection("/prototype/editorial/photography", "playful")).toBe(
      "/prototype/playful/photography",
    );
  });

  it("goes to the direction's home from the index", () => {
    expect(switchDirection("/prototype", "gallery")).toBe("/prototype/gallery");
    expect(directionOf("/prototype")).toBeUndefined();
    expect(directionOf("/prototype/nope")).toBeUndefined();
  });
});

describe("switcherMachine", () => {
  it("only moves `current` once navigation lands", () => {
    const actor = createActor(switcherMachine, { input: { current: "editorial" } }).start();
    actor.send({ type: "SWITCH", to: "gallery" });
    expect(actor.getSnapshot().value).toBe("switching");
    expect(actor.getSnapshot().context).toEqual({ current: "editorial", target: "gallery" });
    actor.send({ type: "ARRIVED", at: "gallery" });
    expect(actor.getSnapshot().value).toBe("settled");
    expect(actor.getSnapshot().context).toEqual({ current: "gallery", target: undefined });
  });

  it("ignores a switch to the direction already shown", () => {
    const actor = createActor(switcherMachine, { input: { current: "editorial" } }).start();
    actor.send({ type: "SWITCH", to: "editorial" });
    expect(actor.getSnapshot().value).toBe("settled");
  });
});
