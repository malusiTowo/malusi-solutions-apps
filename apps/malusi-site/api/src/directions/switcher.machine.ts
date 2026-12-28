import { assign, setup } from "xstate";
import type { Direction } from "./directions";

/**
 * Follows the URL rather than leading it: the target is highlighted as soon as it is
 * chosen, and `current` only moves once navigation has actually landed. Any
 * navigation settles a pending switch, so back/forward can never leave it stuck.
 */
export const switcherMachine = setup({
  types: {
    context: {} as { current: Direction | undefined; target: Direction | undefined },
    input: {} as { current: Direction | undefined },
    events: {} as
      | { type: "SWITCH"; to: Direction }
      | { type: "ARRIVED"; at: Direction | undefined },
  },
}).createMachine({
  id: "directionSwitcher",
  context: ({ input }) => ({ current: input.current, target: undefined }),
  initial: "settled",
  on: {
    SWITCH: {
      guard: ({ context, event }) => event.to !== context.current,
      target: ".switching",
      actions: assign({ target: ({ event }) => event.to }),
    },
    ARRIVED: {
      target: ".settled",
      actions: assign({ current: ({ event }) => event.at, target: undefined }),
    },
  },
  states: { settled: {}, switching: {} },
});
