import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { crateMachine } from "./crate.machine";

const open = (count: number, front?: number) =>
  createActor(crateMachine, {
    input: front === undefined ? { count } : { count, front },
  }).start();

describe("crateMachine", () => {
  it("wraps at both ends", () => {
    const crate = open(3);
    crate.send({ type: "PREVIOUS" });
    expect(crate.getSnapshot().context.front).toBe(2);
    crate.send({ type: "NEXT" });
    expect(crate.getSnapshot().context.front).toBe(0);
  });

  it("pulls a sleeve forward, but only one that is in the crate", () => {
    const crate = open(3, 1);
    crate.send({ type: "PULL", index: 2 });
    crate.send({ type: "PULL", index: 3 });
    crate.send({ type: "PULL", index: -1 });
    expect(crate.getSnapshot().context.front).toBe(2);
  });

  it("survives an empty crate", () => {
    const crate = open(0);
    crate.send({ type: "NEXT" });
    expect(crate.getSnapshot().context.front).toBe(0);
  });
});
