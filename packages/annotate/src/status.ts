import { setup, transition } from "xstate";
import type { AnnotationStatus } from "./schema";

/**
 * The note lifecycle: open → resolved | dismissed, and either one back to open. The
 * server guards PATCH with it and the overlays derive their action buttons from it, so
 * a transition the UI offers is always one the API accepts.
 */
export const annotationStatusMachine = setup({
  types: {
    events: {} as { type: "resolve" } | { type: "dismiss" } | { type: "reopen" },
  },
}).createMachine({
  id: "annotationStatus",
  initial: "open",
  states: {
    open: { on: { resolve: "resolved", dismiss: "dismissed" } },
    resolved: { on: { reopen: "open" } },
    dismissed: { on: { reopen: "open" } },
  },
});

export type AnnotationStatusAction = "resolve" | "dismiss" | "reopen";

const actions: ReadonlyArray<AnnotationStatusAction> = ["resolve", "dismiss", "reopen"];

/** The status `action` leads to from `from`, or `undefined` if the machine forbids it. */
export function nextStatus(
  from: AnnotationStatus,
  action: AnnotationStatusAction,
): AnnotationStatus | undefined {
  const snapshot = annotationStatusMachine.resolveState({ value: from });
  if (!snapshot.can({ type: action })) return undefined;
  const [next] = transition(annotationStatusMachine, snapshot, { type: action });
  return next.value as AnnotationStatus;
}

/** Actions available from `status`, in display order. */
export function availableActions(status: AnnotationStatus): ReadonlyArray<AnnotationStatusAction> {
  return actions.filter((action) => nextStatus(status, action) !== undefined);
}

/** Whether a note may move from `from` to `to`. Staying put is always allowed. */
export function canTransition(from: AnnotationStatus, to: AnnotationStatus): boolean {
  return from === to || actions.some((action) => nextStatus(from, action) === to);
}
