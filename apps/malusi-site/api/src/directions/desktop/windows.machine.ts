import { assign, setup } from "xstate";

export interface Placed {
  readonly id: string;
  /** How far it has been dragged from where it first opened, in pixels. */
  readonly x: number;
  readonly y: number;
}

/** How far a window can still travel each way before its title bar leaves the desktop. */
export interface Room {
  readonly left: number;
  readonly right: number;
  readonly up: number;
  readonly down: number;
}

const between = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

/**
 * The open windows, back to front: the last one is on top and has focus. Closing a window
 * forgets where it was dragged, so a lost one always comes back somewhere sensible.
 */
export const windowsMachine = setup({
  types: {
    context: {} as { stack: ReadonlyArray<Placed> },
    input: {} as { open: ReadonlyArray<string> },
    events: {} as
      | { type: "OPEN"; id: string }
      | { type: "FOCUS"; id: string }
      | { type: "CLOSE"; id: string }
      | { type: "MOVE"; id: string; x: number; y: number; room: Room },
  },
}).createMachine({
  id: "windows",
  context: ({ input }) => ({ stack: input.open.map((id) => ({ id, x: 0, y: 0 })) }),
  on: {
    OPEN: {
      actions: assign(({ context, event }) => ({
        stack: [
          ...context.stack.filter(({ id }) => id !== event.id),
          context.stack.find(({ id }) => id === event.id) ?? { id: event.id, x: 0, y: 0 },
        ],
      })),
    },
    FOCUS: {
      guard: ({ context, event }) => context.stack.at(-1)?.id !== event.id,
      actions: assign(({ context, event }) => ({
        stack: [
          ...context.stack.filter(({ id }) => id !== event.id),
          ...context.stack.filter(({ id }) => id === event.id),
        ],
      })),
    },
    CLOSE: {
      actions: assign(({ context, event }) => ({
        stack: context.stack.filter(({ id }) => id !== event.id),
      })),
    },
    MOVE: {
      actions: assign(({ context, event: { id, x, y, room } }) => ({
        stack: context.stack.map((window) =>
          window.id === id
            ? {
                id,
                x: window.x + between(x, -Math.max(room.left, 0), Math.max(room.right, 0)),
                y: window.y + between(y, -Math.max(room.up, 0), Math.max(room.down, 0)),
              }
            : window,
        ),
      })),
    },
  },
});
