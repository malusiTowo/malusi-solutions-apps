import { setup, transition } from "xstate";
import type { SessionState } from "../models/discovery";

export type SessionEvent =
  | { readonly type: "START" }
  | { readonly type: "ADVANCE" }
  | { readonly type: "FAIL" }
  | { readonly type: "CANCEL" };

/**
 * The discovery-session lifecycle:
 * `draft → collecting → extracting → clustering → scoring → ready`, with `failed`
 * and `cancelled`. Pure — no actors — so the server pipeline uses it to reject
 * invalid stage changes and the dashboard can read the same state names.
 */
export const sessionMachine = setup({
  types: { events: {} as SessionEvent },
}).createMachine({
  id: "discoverySession",
  initial: "draft",
  states: {
    draft: { on: { START: "collecting", CANCEL: "cancelled" } },
    collecting: { on: { ADVANCE: "extracting", FAIL: "failed", CANCEL: "cancelled" } },
    extracting: { on: { ADVANCE: "clustering", FAIL: "failed", CANCEL: "cancelled" } },
    clustering: { on: { ADVANCE: "scoring", FAIL: "failed", CANCEL: "cancelled" } },
    scoring: { on: { ADVANCE: "ready", FAIL: "failed", CANCEL: "cancelled" } },
    ready: { type: "final" },
    failed: { type: "final" },
    cancelled: { type: "final" },
  },
});

/** The state `event` leads to from `from`, or `null` when the machine rejects it. */
export const nextSessionState = (from: SessionState, event: SessionEvent): SessionState | null => {
  const [next] = transition(sessionMachine, sessionMachine.resolveState({ value: from }), event);
  const value = next.value as SessionState;
  return value === from ? null : value;
};
