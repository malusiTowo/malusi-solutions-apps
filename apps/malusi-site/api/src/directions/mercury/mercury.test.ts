import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { float } from "./orbit";
import { stageMachine } from "./stage.machine";

describe("float", () => {
  it("keeps every moon and its name inside the stage", () => {
    for (const box of [
      { width: 390, height: 560 },
      { width: 1440, height: 560 },
    ]) {
      for (const count of [1, 5, 9]) {
        for (let seconds = 0; seconds < 130; seconds += 7) {
          for (const { x, y, r } of float(box, count, seconds).moons) {
            expect(x - r).toBeGreaterThanOrEqual(0);
            expect(x + r).toBeLessThanOrEqual(box.width);
            expect(y - r).toBeGreaterThanOrEqual(0);
            expect(y + r + 30).toBeLessThanOrEqual(box.height);
          }
        }
      }
    }
  });

  it("swells the held moon only", () => {
    const box = { width: 1000, height: 600 };
    const [first, second] = float(box, 2, 0, 1).moons;
    expect(second?.r).toBeGreaterThan(first?.r ?? 0);
  });
});

describe("stageMachine", () => {
  it("holds still under the pointer and flows on afterwards", () => {
    const actor = createActor(stageMachine).start();
    actor.send({ type: "SEEN" });
    actor.send({ type: "HOLD", index: 2 });
    expect(actor.getSnapshot().value).toMatchObject({ motion: "holding" });
    expect(actor.getSnapshot().context.held).toBe(2);
    actor.send({ type: "RELEASE" });
    expect(actor.getSnapshot().value).toMatchObject({ motion: "flowing" });
    expect(actor.getSnapshot().context.held).toBeUndefined();
  });

  it("never moves once stillness is asked for", () => {
    const actor = createActor(stageMachine).start();
    actor.send({ type: "STILL" });
    actor.send({ type: "SEEN" });
    actor.send({ type: "RELEASE" });
    expect(actor.getSnapshot().value).toMatchObject({ motion: "still" });
  });

  it("falls back to CSS when the graphics context is lost", () => {
    const actor = createActor(stageMachine).start();
    actor.send({ type: "GL_READY" });
    expect(actor.getSnapshot().value).toMatchObject({ surface: "liquid" });
    actor.send({ type: "GL_LOST" });
    expect(actor.getSnapshot().value).toMatchObject({ surface: "css" });
  });
});
