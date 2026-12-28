import { setup, transition } from "xstate";
import type { DismissReason, TriageStatus } from "../models/discovery";

export type TriageEvent =
  | { readonly type: "REVIEW" }
  | { readonly type: "SAVE" }
  | { readonly type: "DISMISS"; readonly reason: DismissReason; readonly note?: string }
  | { readonly type: "UNDO" };

/**
 * Opportunity triage: `new → reviewing → saved | dismissed`, with `UNDO` back to
 * `reviewing`. A saved opportunity has to be undone before it can be dismissed (and
 * vice versa), so every decision in the history is a deliberate one.
 */
export const triageMachine = setup({
  types: { events: {} as TriageEvent },
  guards: {
    hasReason: ({ event }) => event.type === "DISMISS" && event.reason.length > 0,
  },
}).createMachine({
  id: "opportunityTriage",
  initial: "new",
  states: {
    new: {
      on: {
        REVIEW: "reviewing",
        SAVE: "saved",
        DISMISS: { target: "dismissed", guard: "hasReason" },
      },
    },
    reviewing: {
      on: {
        SAVE: "saved",
        DISMISS: { target: "dismissed", guard: "hasReason" },
      },
    },
    saved: { on: { UNDO: "reviewing" } },
    dismissed: { on: { UNDO: "reviewing" } },
  },
});

/** The status `event` leads to from `from`, or `null` when the machine rejects it. */
export const nextTriageStatus = (from: TriageStatus, event: TriageEvent): TriageStatus | null => {
  const [next] = transition(triageMachine, triageMachine.resolveState({ value: from }), event);
  const value = next.value as TriageStatus;
  return value === from ? null : value;
};
