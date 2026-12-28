import { assign, setup } from "xstate";
import type { Note, NoteTarget } from "./note";

/**
 * The notes overlay. `idle` is collapsed to one button in the review bar; `picking`
 * captures the next click on the page; `composing` writes the note for it; `notes`
 * lists what has been saved.
 */
export const notesMachine = setup({
  types: {
    context: {} as {
      notes: ReadonlyArray<Note>;
      draft: NoteTarget | undefined;
      /** False until storage has been read, so an empty start never overwrites it. */
      restored: boolean;
    },
    events: {} as
      | { type: "RESTORE"; notes: ReadonlyArray<Note> }
      | { type: "PICK" }
      | { type: "PICKED"; target: NoteTarget }
      | { type: "SAVE"; id: string; createdAt: string; comment: string }
      | { type: "DELETE"; id: string }
      | { type: "CLEAR" }
      | { type: "OPEN" }
      | { type: "CANCEL" }
      | { type: "COLLAPSE" },
  },
  actions: { dropDraft: assign({ draft: undefined }) },
  guards: {
    hasComment: ({ event }) => event.type === "SAVE" && event.comment.trim().length > 0,
  },
}).createMachine({
  id: "notes",
  context: { notes: [], draft: undefined, restored: false },
  initial: "idle",
  on: {
    RESTORE: { actions: assign({ notes: ({ event }) => event.notes, restored: true }) },
    COLLAPSE: { target: ".idle" },
  },
  states: {
    idle: { entry: "dropDraft", on: { PICK: "picking", OPEN: "notes" } },
    picking: {
      entry: "dropDraft",
      on: {
        PICKED: {
          target: "composing",
          actions: assign({ draft: ({ event }) => event.target }),
        },
        CANCEL: "notes",
      },
    },
    composing: {
      on: {
        SAVE: {
          guard: "hasComment",
          target: "notes",
          actions: assign({
            notes: ({ context, event }) =>
              context.draft
                ? [
                    ...context.notes,
                    {
                      id: event.id,
                      createdAt: event.createdAt,
                      comment: event.comment.trim(),
                      target: context.draft,
                    },
                  ]
                : context.notes,
          }),
        },
        PICK: "picking",
        CANCEL: "notes",
      },
    },
    notes: {
      entry: "dropDraft",
      on: {
        PICK: "picking",
        DELETE: {
          actions: assign({
            notes: ({ context, event }) => context.notes.filter((note) => note.id !== event.id),
          }),
        },
        CLEAR: { actions: assign({ notes: [] }) },
      },
    },
  },
});
