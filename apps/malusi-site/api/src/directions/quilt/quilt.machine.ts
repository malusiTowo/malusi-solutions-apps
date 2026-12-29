import { assign, setup } from "xstate";

/** Which shuffle of the patchwork is on show. */
export const quiltMachine = setup({
  types: {
    context: {} as { shuffle: number },
    events: {} as { type: "RESHUFFLE" },
  },
}).createMachine({
  id: "quilt",
  context: { shuffle: 0 },
  on: {
    RESHUFFLE: { actions: assign({ shuffle: ({ context }) => context.shuffle + 1 }) },
  },
});
