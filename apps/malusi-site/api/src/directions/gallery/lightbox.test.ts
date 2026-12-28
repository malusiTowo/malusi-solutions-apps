import { expect, it } from "vitest";
import { createActor } from "xstate";
import { lightboxMachine } from "./lightbox.machine";

it("opens on the chosen frame, wraps at both ends, and only moves while open", () => {
  const actor = createActor(lightboxMachine, { input: { count: 3 } }).start();
  actor.send({ type: "NEXT" });
  expect(actor.getSnapshot().context.index).toBe(0);
  actor.send({ type: "OPEN", index: 2 });
  actor.send({ type: "NEXT" });
  expect(actor.getSnapshot().context.index).toBe(0);
  actor.send({ type: "PREVIOUS" });
  expect(actor.getSnapshot().context.index).toBe(2);
  actor.send({ type: "CLOSE" });
  expect(actor.getSnapshot().value).toBe("closed");
});
