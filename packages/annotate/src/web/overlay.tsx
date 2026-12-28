"use client";

import { useMachine } from "@xstate/react";
import { Effect } from "effect";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { fromPromise } from "xstate";
import { createAnnotationClient } from "../client";
import {
  isDraftSubmittable,
  overlayMachine,
  type SaveNoteInput,
  type SaveNoteOutput,
} from "../machine";
import { DEFAULT_ENDPOINT_PATH } from "../markers";
import { OVERLAY_MARKER } from "../overlay-marker";
import { useAnnotations } from "../react/use-annotations";
import type { Annotation } from "../schema";
import { formatSource } from "../source";
import { nextStatus } from "../status";
import {
  captureElement,
  describeElement,
  findSource,
  isElement,
  locateNote,
  OVERLAY_ATTRIBUTE,
  targetFromEvent,
  type ViewportRect,
  viewportRect,
} from "./dom";
import { CommentPanel, Highlight, InspectHint, Launcher, NotePanel, Pin, Toast } from "./parts";
import { captureViewport } from "./screenshot";
import { useLocationPathname } from "./use-pathname";

export interface AnnotateOverlayProps {
  /** Defaults to the same-origin `/api/dev/annotations`. */
  readonly endpoint?: string;
  /** Sent as `x-annotate-token` when the API requires one. */
  readonly token?: string;
  /** Recorded on new notes. */
  readonly author?: string;
}

const INSPECTING_ATTRIBUTE = "data-annotate-inspecting";

/** Crosshair everywhere except the overlay's own controls, while inspecting. */
const INSPECTING_CSS = `html[${INSPECTING_ATTRIBUTE}] *:not([${OVERLAY_ATTRIBUTE}] *) { cursor: crosshair !important; }`;

/** Events the page must not see while the reviewer is picking an element. */
const SWALLOWED_EVENTS = [
  "pointerdown",
  "pointerup",
  "mousedown",
  "mouseup",
  "click",
  "dblclick",
  "auxclick",
  "contextmenu",
  "touchstart",
  "touchend",
] as const;

const isHotkey = (event: KeyboardEvent): boolean =>
  event.code === "KeyA" && event.altKey && event.shiftKey && !event.metaKey && !event.ctrlKey;

const subscribeNothing = () => () => {};

/** `false` during SSR and hydration, `true` once mounted in a browser. */
function useIsClient(): boolean {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

/** Re-render on scroll and resize (batched per frame) so rects track the page. */
function useRerenderOnLayout(active: boolean): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const schedule = () => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setTick((value) => value + 1);
      });
    };
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [active]);
}

function usePortalContainer(enabled: boolean): HTMLElement | null {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const element = document.createElement("div");
    element.setAttribute(OVERLAY_ATTRIBUTE, OVERLAY_MARKER);
    document.body.appendChild(element);
    setContainer(element);
    return () => {
      element.remove();
      setContainer(null);
    };
  }, [enabled]);
  return container;
}

/**
 * Dev-only point-and-comment overlay. Toggle with Alt+Shift+A or the floating button,
 * hover to highlight, click to comment. Mount it through `AnnotateMount`, which keeps it
 * out of production bundles.
 */
export function AnnotateOverlay(props: AnnotateOverlayProps) {
  const isClient = useIsClient();
  const pathname = useLocationPathname();
  const endpoint = props.endpoint ?? DEFAULT_ENDPOINT_PATH;
  const client = useMemo(
    () => createAnnotationClient({ endpoint, ...(props.token ? { token: props.token } : {}) }),
    [endpoint, props.token],
  );

  const selectedElement = useRef<Element | null>(null);
  const author = props.author;

  const machine = useMemo(
    () =>
      overlayMachine.provide({
        actors: {
          saveNote: fromPromise<SaveNoteOutput, SaveNoteInput>(async ({ input, signal }) => {
            const element = selectedElement.current;
            const screenshot =
              input.attachScreenshot && element?.isConnected
                ? await captureViewport(viewportRect(element))
                : null;
            const annotation = await Effect.runPromise(
              client.create({
                ...input.capture,
                comment: input.comment,
                ...(screenshot ? { screenshot } : {}),
                ...(author ? { author } : {}),
              }),
              { signal },
            );
            return { annotation, screenshotSkipped: input.attachScreenshot && screenshot === null };
          }),
        },
      }),
    [client, author],
  );

  const [snapshot, send] = useMachine(machine, { input: { pathname } });
  const state = snapshot.value;
  const active = state !== "off";
  const inspecting = state === "inspecting";
  const { capture, draft, error, notice, attachScreenshot } = snapshot.context;

  const [hovered, setHovered] = useState<Element | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(null);
  useRerenderOnLayout(active);
  const container = usePortalContainer(isClient);
  const annotations = useAnnotations(client, pathname, isClient, snapshot.context.savedCount);

  useEffect(() => {
    send({ type: "ROUTE_CHANGED", pathname });
    setOpenNoteId(null);
  }, [pathname, send]);

  useEffect(() => {
    if (!inspecting) setHovered(null);
  }, [inspecting]);

  useEffect(() => {
    if (notice === null) return;
    const timer = window.setTimeout(() => send({ type: "DISMISS_NOTICE" }), 4000);
    return () => window.clearTimeout(timer);
  }, [notice, send]);

  // Global hotkey: available whenever the overlay is mounted.
  useEffect(() => {
    if (!isClient) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (isHotkey(event)) {
        event.preventDefault();
        event.stopPropagation();
        send({ type: "TOGGLE" });
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [isClient, send]);

  // While active: track hover, swallow page clicks, and turn a click into a capture.
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    if (inspecting) root.setAttribute(INSPECTING_ATTRIBUTE, "");

    const select = (element: Element) => {
      selectedElement.current = element;
      setOpenNoteId(null);
      send({ type: "SELECT", capture: captureElement(element, window.location.pathname) });
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!inspecting) return;
      setHovered(targetFromEvent(event));
    };

    const onSwallowed = (event: Event) => {
      const target = targetFromEvent(event);
      if (target === null) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === "click") select(target);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        if (openNoteId !== null) setOpenNoteId(null);
        else send({ type: "CANCEL" });
        return;
      }
      // Keyboard picking: Tab to an element, Enter to annotate it.
      const focused = document.activeElement;
      if (
        inspecting &&
        event.key === "Enter" &&
        isElement(focused) &&
        focused !== document.body &&
        targetFromEvent(event) !== null
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        select(focused);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      if (inspecting) setHovered(targetFromEvent(event));
    };

    window.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("focusin", onFocusIn, { capture: true });
    for (const type of SWALLOWED_EVENTS) {
      window.addEventListener(type, onSwallowed, { capture: true });
    }
    return () => {
      root.removeAttribute(INSPECTING_ATTRIBUTE);
      window.removeEventListener("pointermove", onPointerMove, { capture: true });
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("focusin", onFocusIn, { capture: true });
      for (const type of SWALLOWED_EVENTS) {
        window.removeEventListener(type, onSwallowed, { capture: true });
      }
    };
  }, [active, inspecting, openNoteId, send]);

  if (!isClient || container === null) return null;

  const selected = selectedElement.current;
  const selectedRect: ViewportRect | null =
    capture === null
      ? null
      : selected?.isConnected
        ? viewportRect(selected)
        : {
            left: capture.boundingBox.x - window.scrollX,
            top: capture.boundingBox.y - window.scrollY,
            width: capture.boundingBox.width,
            height: capture.boundingBox.height,
          };

  const hoveredSource = hovered ? findSource(hovered) : undefined;
  const openCount = annotations.notes.filter((note) => note.status === "open").length;
  const openNote = annotations.notes.find((note) => note.id === openNoteId);

  const toast =
    error === null && notice !== null ? (
      notice.kind === "saved" ? (
        <Toast tone="success" onDismiss={() => send({ type: "DISMISS_NOTICE" })}>
          {notice.screenshotSkipped
            ? "Note saved — the screenshot could not be captured."
            : "Note saved."}
        </Toast>
      ) : (
        <Toast tone="neutral" onDismiss={() => send({ type: "DISMISS_NOTICE" })}>
          The page changed, so the unsaved note was discarded.
        </Toast>
      )
    ) : annotations.error !== null && active ? (
      <Toast tone="danger" onDismiss={annotations.reload}>
        Couldn’t load notes: {annotations.error}
      </Toast>
    ) : null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[2147483600] font-sans antialiased">
      <style>{INSPECTING_CSS}</style>
      {active
        ? annotations.notes.map((note: Annotation, index) => (
            <Pin
              key={note.id}
              index={index + 1}
              note={note}
              rect={locateNote(document, note)}
              active={note.id === openNoteId}
              onOpen={() => setOpenNoteId(note.id === openNoteId ? null : note.id)}
            />
          ))
        : null}
      {inspecting ? <InspectHint /> : null}
      {inspecting && hovered ? (
        <Highlight
          tone="hover"
          rect={viewportRect(hovered)}
          label={describeElement(hovered)}
          {...(hoveredSource ? { source: formatSource(hoveredSource) } : {})}
        />
      ) : null}
      {capture !== null && selectedRect !== null ? (
        <>
          <Highlight
            tone="selected"
            rect={selectedRect}
            label={selected ? describeElement(selected) : "element"}
            {...(capture.source ? { source: formatSource(capture.source) } : {})}
          />
          <CommentPanel
            anchor={selectedRect}
            capture={capture}
            draft={draft}
            attachScreenshot={attachScreenshot}
            saving={state === "saving"}
            error={error}
            canSubmit={isDraftSubmittable(draft)}
            onEdit={(text) => send({ type: "EDIT", text })}
            onToggleScreenshot={(enabled) => send({ type: "SET_SCREENSHOT", enabled })}
            onSubmit={() => send({ type: "SUBMIT" })}
            onCancel={() => send({ type: "CANCEL" })}
          />
        </>
      ) : null}
      {active && openNote && capture === null ? (
        <>
          <Highlight
            tone="selected"
            rect={locateNote(document, openNote)}
            label={`Note ${annotations.notes.indexOf(openNote) + 1}`}
            {...(openNote.source ? { source: formatSource(openNote.source) } : {})}
          />
          <NotePanel
            note={openNote}
            anchor={locateNote(document, openNote)}
            onClose={() => setOpenNoteId(null)}
            onAction={(action) => {
              const status = nextStatus(openNote.status, action);
              if (status) void annotations.setStatus(openNote.id, status);
            }}
          />
        </>
      ) : null}
      {toast}
      <Launcher active={active} openCount={openCount} onToggle={() => send({ type: "TOGGLE" })} />
    </div>,
    container,
  );
}

export default AnnotateOverlay;
