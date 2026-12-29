import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { browserMachine } from "./browser.machine";
import { windowsMachine } from "./windows.machine";

const start = (...open: Array<string>) => createActor(windowsMachine, { input: { open } }).start();
const room = { left: 100, right: 100, up: 20, down: 50 };

describe("windowsMachine", () => {
  it("raises a window when it is opened or focused, without opening it twice", () => {
    const actor = start("about", "featured");
    actor.send({ type: "OPEN", id: "films" });
    actor.send({ type: "OPEN", id: "about" });
    actor.send({ type: "FOCUS", id: "featured" });
    expect(actor.getSnapshot().context.stack.map(({ id }) => id)).toEqual([
      "films",
      "about",
      "featured",
    ]);
  });

  it("cannot focus a closed window back into existence", () => {
    const actor = start("about");
    actor.send({ type: "FOCUS", id: "films" });
    expect(actor.getSnapshot().context.stack).toHaveLength(1);
  });

  it("stops a drag at the edge of the desktop", () => {
    const actor = start("about");
    actor.send({ type: "MOVE", id: "about", x: 40, y: -500, room });
    expect(actor.getSnapshot().context.stack[0]).toEqual({ id: "about", x: 40, y: -20 });
  });

  it("reopens a closed window where it first stood", () => {
    const actor = start("about");
    actor.send({ type: "MOVE", id: "about", x: 40, y: 10, room });
    actor.send({ type: "CLOSE", id: "about" });
    expect(actor.getSnapshot().context.stack).toEqual([]);
    actor.send({ type: "OPEN", id: "about" });
    expect(actor.getSnapshot().context.stack).toEqual([{ id: "about", x: 0, y: 0 }]);
  });
});

describe("browserMachine", () => {
  it("opens in the category's own view and keeps the selection when it changes", () => {
    const actor = createActor(browserMachine, { input: { selected: "a", view: "list" } }).start();
    expect(actor.getSnapshot().value).toBe("list");
    actor.send({ type: "SELECT", id: "b" });
    actor.send({ type: "SHOW", view: "icons" });
    expect(actor.getSnapshot().value).toBe("icons");
    expect(actor.getSnapshot().context.selected).toBe("b");
    actor.send({ type: "SHOW", view: "list" });
    expect(actor.getSnapshot().value).toBe("list");
  });
});
