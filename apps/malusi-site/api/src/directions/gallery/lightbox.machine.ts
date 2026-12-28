import { assign, setup } from "xstate";

/** A modal viewer over `count` frames that wraps at both ends. */
export const lightboxMachine = setup({
  types: {
    context: {} as { index: number; count: number },
    input: {} as { count: number },
    events: {} as
      | { type: "OPEN"; index: number }
      | { type: "NEXT" }
      | { type: "PREVIOUS" }
      | { type: "CLOSE" },
  },
}).createMachine({
  id: "lightbox",
  context: ({ input }) => ({ index: 0, count: input.count }),
  initial: "closed",
  states: {
    closed: {
      on: {
        OPEN: { target: "open", actions: assign({ index: ({ event }) => event.index }) },
      },
    },
    open: {
      on: {
        NEXT: {
          actions: assign({ index: ({ context }) => (context.index + 1) % context.count }),
        },
        PREVIOUS: {
          actions: assign({
            index: ({ context }) => (context.index - 1 + context.count) % context.count,
          }),
        },
        CLOSE: "closed",
      },
    },
  },
});
