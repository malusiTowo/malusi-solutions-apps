import { describe, expect, it } from "vitest";
import { createActor, fromPromise, waitFor } from "xstate";
import {
  type OverlayCapture,
  overlayMachine,
  type SaveNoteInput,
  type SaveNoteOutput,
} from "./machine";
import type { Annotation } from "./schema";

const capture = (route = "/habits"): OverlayCapture => ({
  surface: "web",
  route,
  locator: { selector: "main > h1" },
  boundingBox: { x: 0, y: 0, width: 100, height: 20 },
  viewport: { width: 1280, height: 720 },
});

const savedAnnotation = (input: SaveNoteInput): Annotation => ({
  id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  product: "habitual",
  ...input.capture,
  comment: input.comment.trim(),
  status: "open",
  createdAt: "2026-12-28T12:00:00.000Z",
  updatedAt: "2026-12-28T12:00:00.000Z",
});

/** A save actor whose outcome the test controls, recording every call. */
function controlledSave() {
  const calls: SaveNoteInput[] = [];
  let settle: { resolve: (output: SaveNoteOutput) => void; reject: (error: Error) => void } | null =
    null;
  const logic = fromPromise<SaveNoteOutput, SaveNoteInput>(
    ({ input }) =>
      new Promise((resolve, reject) => {
        calls.push(input);
        settle = { resolve, reject };
      }),
  );
  return {
    calls,
    logic,
    resolve: (input: SaveNoteInput) =>
      settle?.resolve({ annotation: savedAnnotation(input), screenshotSkipped: false }),
    reject: (message: string) => settle?.reject(new Error(message)),
  };
}

function start(save = controlledSave()) {
  const actor = createActor(overlayMachine.provide({ actors: { saveNote: save.logic } }), {
    input: { pathname: "/habits" },
  });
  actor.start();
  return { actor, save };
}

describe("overlayMachine", () => {
  it("goes off → inspecting → commenting → saving → inspecting", async () => {
    const { actor, save } = start();
    expect(actor.getSnapshot().value).toBe("off");
    actor.send({ type: "TOGGLE" });
    expect(actor.getSnapshot().value).toBe("inspecting");
    actor.send({ type: "SELECT", capture: capture() });
    expect(actor.getSnapshot().value).toBe("commenting");
    actor.send({ type: "EDIT", text: "  Bigger title  " });
    actor.send({ type: "SUBMIT" });
    expect(actor.getSnapshot().value).toBe("saving");
    expect(save.calls[0]?.comment).toBe("  Bigger title  ");
    save.resolve(save.calls[0] as SaveNoteInput);
    await waitFor(actor, (snapshot) => snapshot.matches("inspecting"));
    const context = actor.getSnapshot().context;
    expect(context.capture).toBeNull();
    expect(context.draft).toBe("");
    expect(context.savedCount).toBe(1);
    expect(context.notice).toEqual({ kind: "saved", screenshotSkipped: false });
  });

  it("will not submit an empty or whitespace-only draft", () => {
    const { actor, save } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "SUBMIT" });
    actor.send({ type: "EDIT", text: "   \n " });
    actor.send({ type: "SUBMIT" });
    expect(actor.getSnapshot().value).toBe("commenting");
    expect(save.calls).toHaveLength(0);
  });

  it("cancel discards the selection; a second cancel turns the overlay off", () => {
    const { actor } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "draft" });
    actor.send({ type: "CANCEL" });
    expect(actor.getSnapshot().value).toBe("inspecting");
    expect(actor.getSnapshot().context.draft).toBe("");
    actor.send({ type: "CANCEL" });
    expect(actor.getSnapshot().value).toBe("off");
  });

  it("toggling while a comment box is open closes it and drops the draft", () => {
    const { actor } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "half a thought" });
    actor.send({ type: "TOGGLE" });
    expect(actor.getSnapshot().value).toBe("off");
    expect(actor.getSnapshot().context.capture).toBeNull();
    actor.send({ type: "TOGGLE" });
    expect(actor.getSnapshot().context.draft).toBe("");
  });

  it("re-targets an open comment without losing the draft", () => {
    const { actor } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "keep me" });
    const other = { ...capture(), locator: { selector: "footer" } };
    actor.send({ type: "SELECT", capture: other });
    expect(actor.getSnapshot().context.capture?.locator.selector).toBe("footer");
    expect(actor.getSnapshot().context.draft).toBe("keep me");
  });

  it("drops the capture when the route changes mid-comment", () => {
    const { actor } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture("/habits") });
    actor.send({ type: "EDIT", text: "stale" });
    actor.send({ type: "ROUTE_CHANGED", pathname: "/habits" });
    expect(actor.getSnapshot().value).toBe("commenting");
    actor.send({ type: "ROUTE_CHANGED", pathname: "/stats" });
    expect(actor.getSnapshot().value).toBe("inspecting");
    expect(actor.getSnapshot().context).toMatchObject({
      capture: null,
      draft: "",
      pathname: "/stats",
      notice: { kind: "route-changed" },
    });
  });

  it("ignores toggle and cancel while a save is in flight", async () => {
    const { actor, save } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "in flight" });
    actor.send({ type: "SUBMIT" });
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "CANCEL" });
    actor.send({ type: "ROUTE_CHANGED", pathname: "/elsewhere" });
    expect(actor.getSnapshot().value).toBe("saving");
    save.resolve(save.calls[0] as SaveNoteInput);
    await waitFor(actor, (snapshot) => snapshot.matches("inspecting"));
  });

  it("keeps the draft after a failed save so the reviewer can retry", async () => {
    const { actor, save } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "retry me" });
    actor.send({ type: "SUBMIT" });
    save.reject("Could not reach http://192.168.1.20:3000");
    await waitFor(actor, (snapshot) => snapshot.matches("commenting"));
    expect(actor.getSnapshot().context).toMatchObject({
      draft: "retry me",
      error: "Could not reach http://192.168.1.20:3000",
    });
    actor.send({ type: "SUBMIT" });
    expect(actor.getSnapshot().value).toBe("saving");
    expect(actor.getSnapshot().context.error).toBeNull();
    expect(save.calls).toHaveLength(2);
  });

  it("passes the screenshot preference to the save actor", () => {
    const { actor, save } = start();
    actor.send({ type: "TOGGLE" });
    actor.send({ type: "SET_SCREENSHOT", enabled: false });
    actor.send({ type: "SELECT", capture: capture() });
    actor.send({ type: "EDIT", text: "no picture" });
    actor.send({ type: "SUBMIT" });
    expect(save.calls[0]?.attachScreenshot).toBe(false);
  });
});
