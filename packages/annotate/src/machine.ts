import { assign, fromPromise, setup } from "xstate";
import {
  type Annotation,
  AnnotationLimits,
  type AnnotationSurface,
  type BoundingBox,
  type Locator,
  type SourceLocation,
  type Viewport,
} from "./schema";

/** Everything the overlay knows about the element a reviewer picked. */
export interface OverlayCapture {
  readonly surface: AnnotationSurface;
  readonly route: string;
  readonly locator: Locator;
  readonly source?: SourceLocation;
  readonly boundingBox: BoundingBox;
  readonly viewport: Viewport;
}

export interface SaveNoteInput {
  readonly capture: OverlayCapture;
  readonly comment: string;
  readonly attachScreenshot: boolean;
}

export interface SaveNoteOutput {
  readonly annotation: Annotation;
  /** Set when a screenshot was requested but could not be taken; the note saved anyway. */
  readonly screenshotSkipped: boolean;
}

export type OverlayNotice =
  | { readonly kind: "saved"; readonly screenshotSkipped: boolean }
  | { readonly kind: "route-changed" };

export interface OverlayContext {
  readonly pathname: string;
  readonly capture: OverlayCapture | null;
  readonly draft: string;
  readonly attachScreenshot: boolean;
  readonly error: string | null;
  readonly notice: OverlayNotice | null;
  /** Bumped on every save so note lists know to refetch. */
  readonly savedCount: number;
}

export type OverlayEvent =
  | { readonly type: "TOGGLE" }
  | { readonly type: "CANCEL" }
  | { readonly type: "SELECT"; readonly capture: OverlayCapture }
  | { readonly type: "EDIT"; readonly text: string }
  | { readonly type: "SET_SCREENSHOT"; readonly enabled: boolean }
  | { readonly type: "SUBMIT" }
  | { readonly type: "ROUTE_CHANGED"; readonly pathname: string }
  | { readonly type: "DISMISS_NOTICE" };

export const isDraftSubmittable = (draft: string): boolean => {
  const trimmed = draft.trim();
  return trimmed.length > 0 && trimmed.length <= AnnotationLimits.commentMaxLength;
};

const describeError = (error: unknown): string =>
  error instanceof Error
    ? error.message
    : typeof error === "object" && error !== null && "message" in error
      ? String(error.message)
      : "Could not save the note";

/**
 * The overlay flow shared by web and native:
 *
 *   off ⇄ inspecting → commenting → saving → inspecting
 *
 * Saving is not interruptible — TOGGLE and CANCEL are ignored until the request settles,
 * so a note is never half-sent. A failed save returns to `commenting` with the draft and
 * the error intact, and SUBMIT retries. Leaving the route a capture was taken on drops
 * it, because the element it points at is gone.
 *
 * `saveNote` is a placeholder; each overlay provides the real actor (screenshot + POST).
 */
export const overlayMachine = setup({
  types: {
    context: {} as OverlayContext,
    events: {} as OverlayEvent,
    input: {} as { readonly pathname: string; readonly attachScreenshot?: boolean },
  },
  actors: {
    saveNote: fromPromise<SaveNoteOutput, SaveNoteInput>(() =>
      Promise.reject(new Error("overlayMachine: provide a saveNote actor")),
    ),
  },
  guards: {
    canSubmit: ({ context }) => context.capture !== null && isDraftSubmittable(context.draft),
    leftCaptureRoute: ({ context, event }) =>
      event.type === "ROUTE_CHANGED" &&
      context.capture !== null &&
      event.pathname !== context.capture.route,
  },
  actions: {
    trackRoute: assign({
      pathname: ({ context, event }) =>
        event.type === "ROUTE_CHANGED" ? event.pathname : context.pathname,
    }),
    clearSelection: assign({ capture: null, draft: "", error: null }),
    clearNotice: assign({ notice: null }),
  },
}).createMachine({
  id: "annotateOverlay",
  initial: "off",
  context: ({ input }) => ({
    pathname: input.pathname,
    capture: null,
    draft: "",
    attachScreenshot: input.attachScreenshot ?? true,
    error: null,
    notice: null,
    savedCount: 0,
  }),
  on: {
    ROUTE_CHANGED: { actions: "trackRoute" },
    DISMISS_NOTICE: { actions: "clearNotice" },
    SET_SCREENSHOT: { actions: assign({ attachScreenshot: ({ event }) => event.enabled }) },
  },
  states: {
    off: {
      entry: "clearSelection",
      on: { TOGGLE: { target: "inspecting", actions: "clearNotice" } },
    },
    inspecting: {
      on: {
        TOGGLE: "off",
        CANCEL: "off",
        SELECT: {
          target: "commenting",
          actions: assign({
            capture: ({ event }) => event.capture,
            draft: "",
            error: null,
            notice: null,
          }),
        },
      },
    },
    commenting: {
      on: {
        TOGGLE: "off",
        CANCEL: { target: "inspecting", actions: "clearSelection" },
        // Picking another element re-targets the open comment and keeps what was typed.
        SELECT: { actions: assign({ capture: ({ event }) => event.capture, error: null }) },
        EDIT: { actions: assign({ draft: ({ event }) => event.text }) },
        SUBMIT: { guard: "canSubmit", target: "saving", actions: assign({ error: null }) },
        ROUTE_CHANGED: [
          {
            guard: "leftCaptureRoute",
            target: "inspecting",
            actions: [
              "trackRoute",
              "clearSelection",
              assign({ notice: { kind: "route-changed" } }),
            ],
          },
          { actions: "trackRoute" },
        ],
      },
    },
    saving: {
      invoke: {
        src: "saveNote",
        input: ({ context }) => {
          if (context.capture === null) throw new Error("saving without a capture");
          return {
            capture: context.capture,
            comment: context.draft,
            attachScreenshot: context.attachScreenshot,
          };
        },
        onDone: {
          target: "inspecting",
          actions: [
            "clearSelection",
            assign({
              notice: ({ event }) => ({
                kind: "saved" as const,
                screenshotSkipped: event.output.screenshotSkipped,
              }),
              savedCount: ({ context }) => context.savedCount + 1,
            }),
          ],
        },
        onError: {
          target: "commenting",
          actions: assign({ error: ({ event }) => describeError(event.error) }),
        },
      },
    },
  },
});

export type OverlayMachine = typeof overlayMachine;
