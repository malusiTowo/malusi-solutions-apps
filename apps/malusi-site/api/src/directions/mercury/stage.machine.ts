import { assign, setup } from "xstate";

/**
 * The liquid stage. `motion` stops for anyone who asked for less of it, while the stage is
 * out of sight, and while a name is under the pointer or focused, so no link ever moves
 * away from a click. `surface` starts as plain CSS spheres and stays there without WebGL.
 */
export const stageMachine = setup({
  types: {
    context: {} as { held: number | undefined },
    events: {} as
      | { type: "HOLD"; index: number }
      | { type: "RELEASE" }
      | { type: "HIDDEN" }
      | { type: "SEEN" }
      | { type: "GL_READY" }
      | { type: "GL_LOST" }
      | { type: "STILL" },
  },
  actions: {
    take: assign({
      held: ({ context, event }) => (event.type === "HOLD" ? event.index : context.held),
    }),
    drop: assign({ held: undefined }),
  },
}).createMachine({
  id: "stage",
  context: { held: undefined },
  type: "parallel",
  on: { HOLD: { actions: "take" }, RELEASE: { actions: "drop" } },
  states: {
    motion: {
      // A region's own transition replaces the machine's, so these repeat its actions.
      initial: "asleep",
      states: {
        asleep: { on: { SEEN: "flowing", STILL: "still" } },
        flowing: {
          on: { HOLD: { target: "holding", actions: "take" }, HIDDEN: "asleep", STILL: "still" },
        },
        holding: {
          on: { RELEASE: { target: "flowing", actions: "drop" }, HIDDEN: "asleep", STILL: "still" },
        },
        still: {},
      },
    },
    surface: {
      initial: "css",
      states: {
        css: { on: { GL_READY: "liquid" } },
        liquid: { on: { GL_LOST: "css" } },
      },
    },
  },
});
