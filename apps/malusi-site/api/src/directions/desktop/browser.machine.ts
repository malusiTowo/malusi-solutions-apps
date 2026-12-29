import { assign, setup } from "xstate";

export type View = "icons" | "list";

/** The file browser on a category page: how files are shown, and which one is selected. */
export const browserMachine = setup({
  types: {
    context: {} as { selected: string | undefined; opensAs: View },
    input: {} as { selected: string | undefined; view: View },
    events: {} as { type: "SELECT"; id: string } | { type: "SHOW"; view: View },
  },
  guards: {
    asList: ({ context, event }) =>
      (event.type === "SHOW" ? event.view : context.opensAs) === "list",
  },
}).createMachine({
  id: "browser",
  context: ({ input }) => ({ selected: input.selected, opensAs: input.view }),
  initial: "opening",
  on: {
    SELECT: { actions: assign({ selected: ({ event }) => event.id }) },
    SHOW: [{ guard: "asList", target: ".list" }, { target: ".icons" }],
  },
  states: {
    opening: { always: [{ guard: "asList", target: "list" }, { target: "icons" }] },
    icons: {},
    list: {},
  },
});
