import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { type Note, notesToMarkdown, parseNotes, serializeNotes } from "./note";
import { notesMachine } from "./notes.machine";

const target = {
  path: "/prototype/gallery",
  selector: "main > h1",
  label: "h1: Malusi Towo",
  viewport: "1440×900",
};
const note: Note = { id: "1", comment: "Bigger", createdAt: "2026-01-01T00:00:00Z", target };
const save = (comment: string) =>
  ({ type: "SAVE", id: "1", createdAt: note.createdAt, comment }) as const;

describe("notesMachine", () => {
  it("goes idle → picking → composing → notes and keeps the note", () => {
    const actor = createActor(notesMachine).start();
    actor.send({ type: "PICK" });
    expect(actor.getSnapshot().value).toBe("picking");
    actor.send({ type: "PICKED", target });
    expect(actor.getSnapshot().value).toBe("composing");
    actor.send(save("  Bigger "));
    expect(actor.getSnapshot().value).toBe("notes");
    expect(actor.getSnapshot().context).toMatchObject({ notes: [note], draft: undefined });
  });

  it("stays in composing when the comment is blank", () => {
    const actor = createActor(notesMachine).start();
    actor.send({ type: "PICK" });
    actor.send({ type: "PICKED", target });
    actor.send(save("   "));
    expect(actor.getSnapshot().value).toBe("composing");
  });

  it("collapses from any state and drops an unsaved draft", () => {
    const actor = createActor(notesMachine).start();
    actor.send({ type: "PICK" });
    actor.send({ type: "PICKED", target });
    actor.send({ type: "COLLAPSE" });
    expect(actor.getSnapshot().value).toBe("idle");
    expect(actor.getSnapshot().context.draft).toBeUndefined();
  });

  it("deletes one note and clears the rest", () => {
    const actor = createActor(notesMachine).start();
    actor.send({ type: "RESTORE", notes: [note, { ...note, id: "2" }] });
    actor.send({ type: "OPEN" });
    actor.send({ type: "DELETE", id: "1" });
    expect(actor.getSnapshot().context.notes.map(({ id }) => id)).toEqual(["2"]);
    actor.send({ type: "CLEAR" });
    expect(actor.getSnapshot().context.notes).toEqual([]);
  });
});

describe("note storage and export", () => {
  it("round-trips through storage and treats junk as empty", () => {
    expect(parseNotes(serializeNotes([note]))).toEqual([note]);
    for (const junk of [null, "", "{", "{}", '[{"id":1}]']) expect(parseNotes(junk)).toEqual([]);
  });

  it("groups the export by page", () => {
    const other = { ...note, id: "2", target: { ...target, path: "/prototype/playful" } };
    const markdown = notesToMarkdown([note, other, { ...note, id: "3", comment: "Darker" }]);
    expect(markdown.match(/^## /gm)).toHaveLength(2);
    expect(markdown).toContain("2. Darker");
    expect(markdown).toContain("`main > h1`");
  });
});
