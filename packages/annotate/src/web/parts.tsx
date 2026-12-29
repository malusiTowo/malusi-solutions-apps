import { Button, Card, cn } from "@repo/ui";
import {
  Camera,
  CircleAlert,
  CircleCheck,
  Crosshair,
  FileCode,
  MessageSquarePlus,
  X,
} from "lucide-react";
import { type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { OverlayCapture } from "../machine";
import { actionLabels, relativeTime, statusLabels, truncateMiddle } from "../react/format";
import { type Annotation, AnnotationLimits, type AnnotationStatus } from "../schema";
import { formatSource } from "../source";
import { availableActions, type AnnotationStatusAction } from "../status";
import type { ViewportRect } from "./dom";

const GAP = 12;
const EDGE = 12;
const EASE = "ease-[cubic-bezier(0.16,1,0.3,1)]";

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[6px] border border-border bg-surface-muted px-1 font-sans text-[11px] font-medium text-muted-foreground">
      {children}
    </kbd>
  );
}

/**
 * Place a floating panel next to `anchor`: below it when there is room, otherwise above,
 * always clamped inside the viewport. Measures the panel after layout.
 */
function useAnchoredPosition(
  anchor: ViewportRect,
  panel: RefObject<HTMLElement | null>,
): { left: number; top: number } {
  const [size, setSize] = useState({ width: 352, height: 240 });
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSize({ width: element.offsetWidth, height: element.offsetHeight }),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [panel]);

  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const below = anchor.top + anchor.height + GAP;
  const above = anchor.top - GAP - size.height;
  const fitsBelow = below + size.height <= viewportHeight - EDGE;
  const top = fitsBelow ? below : Math.max(EDGE, above);
  const left = Math.min(
    Math.max(EDGE, anchor.left),
    Math.max(EDGE, viewportWidth - size.width - EDGE),
  );
  return { left, top: Math.min(top, Math.max(EDGE, viewportHeight - size.height - EDGE)) };
}

export function Launcher(props: {
  readonly active: boolean;
  readonly openCount: number;
  readonly onToggle: () => void;
}) {
  return (
    <div className="pointer-events-auto fixed right-4 bottom-4 flex items-center gap-2">
      <Button
        type="button"
        size="sm"
        variant={props.active ? "primary" : "secondary"}
        onClick={props.onToggle}
        aria-pressed={props.active}
        aria-keyshortcuts="Alt+Shift+A"
        title={props.active ? "Stop annotating (Alt+Shift+A)" : "Annotate this page (Alt+Shift+A)"}
        className={cn(
          "shadow-[0_8px_24px_-8px_rgba(0,0,0,0.7)] ring-1",
          props.active ? "ring-accent-muted" : "ring-border",
        )}
      >
        {props.active ? (
          <Crosshair aria-hidden className="size-4" />
        ) : (
          <MessageSquarePlus aria-hidden className="size-4" />
        )}
        {props.active ? "Annotating" : "Annotate"}
        {props.openCount > 0 ? (
          <span
            className={cn(
              "ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] tabular-nums",
              props.active ? "bg-background text-accent" : "bg-accent text-accent-foreground",
            )}
            aria-label={`${props.openCount} open notes on this page`}
          >
            {props.openCount}
          </span>
        ) : null}
      </Button>
    </div>
  );
}

export function InspectHint() {
  return (
    <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2">
      <div className="flex items-center gap-2 rounded-full border border-border bg-surface-elevated/95 py-1.5 pr-2 pl-3 text-xs text-muted-foreground shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)]">
        <Crosshair aria-hidden className="size-3.5 text-accent" />
        <span>Click any element to leave a note</span>
        <Kbd>Esc</Kbd>
      </div>
    </div>
  );
}

export function Highlight(props: {
  readonly rect: ViewportRect;
  readonly label: string;
  readonly source?: string;
  readonly tone: "hover" | "selected";
}) {
  const { rect } = props;
  const chipAbove = rect.top > 28;
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none fixed top-0 left-0 rounded-[4px] border-2 border-accent transition-[transform,width,height] duration-150 motion-reduce:transition-none",
        EASE,
        props.tone === "hover" ? "bg-accent/10" : "bg-accent/5",
      )}
      style={{
        transform: `translate(${rect.left - 2}px, ${rect.top - 2}px)`,
        width: Math.max(rect.width, 2) + 4,
        height: Math.max(rect.height, 2) + 4,
      }}
    >
      <div
        className={cn(
          "absolute left-[-2px] flex max-w-[min(28rem,90vw)] items-center gap-1.5 rounded-[4px] bg-accent px-1.5 py-0.5 text-[11px] leading-4 font-semibold whitespace-nowrap text-accent-foreground",
          chipAbove ? "bottom-full mb-1" : "top-full mt-1",
        )}
      >
        <span>{props.label}</span>
        {props.source ? (
          <span className="truncate font-mono font-medium opacity-80">
            {truncateMiddle(props.source, 48)}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function SourceLine({ capture }: { capture: OverlayCapture }) {
  if (!capture.source) {
    return (
      <p className="text-xs text-muted-foreground">
        No source location — the selector will be recorded instead.
      </p>
    );
  }
  const source = formatSource(capture.source);
  return (
    <p className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground" title={source}>
      <FileCode aria-hidden className="size-3.5 shrink-0 text-accent" />
      <span className="truncate font-mono">{truncateMiddle(source, 52)}</span>
    </p>
  );
}

export function CommentPanel(props: {
  readonly anchor: ViewportRect;
  readonly capture: OverlayCapture;
  readonly draft: string;
  readonly attachScreenshot: boolean;
  readonly saving: boolean;
  readonly error: string | null;
  readonly canSubmit: boolean;
  readonly onEdit: (text: string) => void;
  readonly onToggleScreenshot: (enabled: boolean) => void;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}) {
  const panel = useRef<HTMLFormElement>(null);
  const position = useAnchoredPosition(props.anchor, panel);
  const remaining = AnnotationLimits.commentMaxLength - props.draft.length;
  const isMac = typeof navigator !== "undefined" && /Mac|iP(hone|ad)/.test(navigator.platform);

  return (
    <form
      ref={panel}
      role="dialog"
      aria-label="Add a note"
      className="pointer-events-auto fixed top-0 left-0 w-[22rem] max-w-[calc(100vw-24px)]"
      style={{ transform: `translate(${position.left}px, ${position.top}px)` }}
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <Card className="flex flex-col gap-3 p-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)]">
        <SourceLine capture={props.capture} />
        <label className="sr-only" htmlFor="repo-annotate-comment">
          Note
        </label>
        <textarea
          id="repo-annotate-comment"
          autoFocus
          dir="auto"
          rows={4}
          maxLength={AnnotationLimits.commentMaxLength}
          value={props.draft}
          disabled={props.saving}
          placeholder="What should change here?"
          onChange={(event) => props.onEdit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              props.onSubmit();
            }
          }}
          className="min-h-24 w-full resize-y rounded-md border border-border bg-background px-3 py-2 text-sm leading-relaxed text-foreground caret-accent placeholder:text-muted-foreground selection:bg-accent selection:text-accent-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60"
        />
        {props.error ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg bg-danger/10 px-3 py-2 text-xs leading-relaxed text-danger"
          >
            <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
            <span>{props.error} Your note is still here — save again to retry.</span>
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground select-none">
            <input
              type="checkbox"
              checked={props.attachScreenshot}
              disabled={props.saving}
              onChange={(event) => props.onToggleScreenshot(event.target.checked)}
              className="size-3.5 accent-accent"
            />
            <Camera aria-hidden className="size-3.5" />
            Screenshot
          </label>
          {remaining < 400 ? (
            <span
              className={cn(
                "text-xs tabular-nums",
                remaining < 50 ? "text-warning" : "text-muted-foreground",
              )}
            >
              {remaining}
            </span>
          ) : null}
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onCancel}
            disabled={props.saving}
          >
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={!props.canSubmit || props.saving}>
            {props.saving ? "Saving…" : "Save note"}
            {props.saving ? null : (
              <span className="text-[11px] font-medium opacity-70">{isMac ? "⌘↵" : "Ctrl ↵"}</span>
            )}
          </Button>
        </div>
      </Card>
    </form>
  );
}

const pinTones: Record<AnnotationStatus, string> = {
  open: "bg-accent text-accent-foreground",
  resolved: "bg-success text-accent-foreground",
  dismissed: "bg-surface-muted text-muted-foreground",
};

export function Pin(props: {
  readonly index: number;
  readonly note: Annotation;
  readonly rect: ViewportRect;
  readonly active: boolean;
  readonly onOpen: () => void;
}) {
  const left = Math.min(
    Math.max(4, props.rect.left + props.rect.width - 12),
    window.innerWidth - 28,
  );
  const top = Math.min(Math.max(4, props.rect.top - 12), window.innerHeight - 28);
  return (
    <button
      type="button"
      onClick={props.onOpen}
      aria-label={`Note ${props.index}: ${statusLabels[props.note.status]}`}
      aria-expanded={props.active}
      className={cn(
        "pointer-events-auto fixed top-0 left-0 grid size-6 place-items-center rounded-full text-[11px] font-bold tabular-nums ring-2 ring-background shadow-[0_4px_12px_-4px_rgba(0,0,0,0.8)] transition-transform duration-150 hover:scale-110 focus-visible:ring-accent focus-visible:outline-none motion-reduce:transition-none",
        EASE,
        pinTones[props.note.status],
        props.active && "scale-110",
      )}
      style={{ transform: `translate(${left}px, ${top}px)` }}
    >
      {props.index}
    </button>
  );
}

const badgeTones: Record<AnnotationStatus, string> = {
  open: "bg-accent/15 text-accent",
  resolved: "bg-success/15 text-success",
  dismissed: "bg-surface-muted text-muted-foreground",
};

export function NotePanel(props: {
  readonly note: Annotation;
  readonly anchor: ViewportRect;
  readonly onAction: (action: AnnotationStatusAction) => void;
  readonly onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const position = useAnchoredPosition(props.anchor, panel);
  const { note } = props;
  return (
    <div
      ref={panel}
      role="dialog"
      aria-label="Note"
      className="pointer-events-auto fixed top-0 left-0 w-[22rem] max-w-[calc(100vw-24px)]"
      style={{ transform: `translate(${position.left}px, ${position.top}px)` }}
    >
      <Card className="flex flex-col gap-3 p-4 shadow-[0_16px_40px_-16px_rgba(0,0,0,0.85)]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <span className={cn("rounded-full px-2 py-0.5 font-semibold", badgeTones[note.status])}>
              {statusLabels[note.status]}
            </span>
            <span className="text-muted-foreground">
              {note.author ? `${note.author} · ` : ""}
              {relativeTime(note.createdAt)}
            </span>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={props.onClose}
            aria-label="Close note"
            className="size-7 px-0"
          >
            <X aria-hidden className="size-4" />
          </Button>
        </div>
        <p
          dir="auto"
          className="text-sm leading-relaxed break-words whitespace-pre-wrap text-foreground"
        >
          {note.comment}
        </p>
        {note.source ? (
          <p
            className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground"
            title={formatSource(note.source)}
          >
            <FileCode aria-hidden className="size-3.5 shrink-0" />
            <span className="truncate font-mono">
              {truncateMiddle(formatSource(note.source), 52)}
            </span>
          </p>
        ) : null}
        <div className="flex items-center justify-end gap-2">
          {availableActions(note.status).map((action) => (
            <Button
              key={action}
              type="button"
              size="sm"
              variant={action === "resolve" ? "primary" : "outline"}
              onClick={() => props.onAction(action)}
            >
              {action === "resolve" ? <CircleCheck aria-hidden className="size-4" /> : null}
              {actionLabels[action]}
            </Button>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function Toast(props: {
  readonly tone: "success" | "danger" | "neutral";
  readonly children: ReactNode;
  readonly onDismiss: () => void;
}) {
  return (
    <div className="pointer-events-auto fixed bottom-16 left-1/2 -translate-x-1/2">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 rounded-full border border-border bg-surface-elevated py-2 pr-2 pl-3 text-sm text-foreground shadow-[0_12px_32px_-12px_rgba(0,0,0,0.85)]"
      >
        {props.tone === "success" ? (
          <CircleCheck aria-hidden className="size-4 text-success" />
        ) : (
          <CircleAlert
            aria-hidden
            className={cn("size-4", props.tone === "danger" ? "text-danger" : "text-warning")}
          />
        )}
        <span>{props.children}</span>
        <button
          type="button"
          onClick={props.onDismiss}
          aria-label="Dismiss"
          className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-surface-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
        >
          <X aria-hidden className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
