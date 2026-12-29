import { assign, setup } from "xstate";

/**
 * Flicking through the crate. The front sleeve is always a real one: stepping past either
 * end wraps, and an index from outside the crate is ignored.
 */
export const crateMachine = setup({
  types: {
    context: {} as { count: number; front: number },
    input: {} as { count: number; front?: number },
    events: {} as { type: "NEXT" } | { type: "PREVIOUS" } | { type: "PULL"; index: number },
  },
  guards: {
    several: ({ context }) => context.count > 1,
  },
}).createMachine({
  id: "crate",
  context: ({ input }) => ({ count: input.count, front: input.front ?? 0 }),
  on: {
    NEXT: {
      guard: "several",
      actions: assign({ front: ({ context }) => (context.front + 1) % context.count }),
    },
    PREVIOUS: {
      guard: "several",
      actions: assign({
        front: ({ context }) => (context.front - 1 + context.count) % context.count,
      }),
    },
    PULL: {
      guard: ({ context, event }) => event.index >= 0 && event.index < context.count,
      actions: assign({ front: ({ event }) => event.index }),
    },
  },
});
