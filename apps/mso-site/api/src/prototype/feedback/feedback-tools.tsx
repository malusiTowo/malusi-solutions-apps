"use client";

import { MessageSquarePlus, NotebookText } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "../prototype-bar.module.css";
import { describeTarget } from "./describe-target";
import {
  type FeedbackNote,
  type FeedbackTarget,
  notesToMarkdown,
  parseNotes,
  STORAGE_KEY,
} from "./notes";

type Mode =
  | { readonly kind: "idle" }
  | { readonly kind: "picking" }
  | { readonly kind: "writing"; readonly element: Element; readonly target: FeedbackTarget }
  | { readonly kind: "notes" };

interface Box {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

const BAR = "[data-prototype-bar]";

const boxOf = (element: Element): Box => {
  const { top, left, width, height } = element.getBoundingClientRect();
  return { top, left, width, height };
};

const loadNotes = () => {
  try {
    return parseNotes(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
};

const saveNotes = (notes: readonly FeedbackNote[]) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
};

const PIN = 26;

/**
 * Where a note's pin is centred. A pin on a link, button or field sits just
 * outside it, so it never hides the control's own label.
 */
const pinPosition = (element: Element, target: FeedbackTarget) => {
  const control = element.closest("a, button, summary, input, select, textarea, label");
  const box = boxOf(control ?? element);
  if (control === null) {
    return {
      top: box.top + (box.height * target.y) / 100,
      left: box.left + (box.width * target.x) / 100,
    };
  }
  const barBottom = document.querySelector(BAR)?.getBoundingClientRect().bottom ?? 0;
  const gap = PIN / 2 + 2;
  const above = box.top - gap;
  return {
    top: above - PIN / 2 < barBottom ? box.top + box.height + gap : above,
    left: box.left + box.width - PIN / 2,
  };
};

/** Re-measure on scroll and resize while something is drawn over the page. */
const useViewportTick = (active: boolean) => {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTick((tick) => tick + 1));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [active]);
};

/**
 * Point-and-comment notes, for local dev only.
 *
 * Every control and panel lives in the prototype bar, which takes its own space
 * at the top of the page. Outlines and pins are drawn over the page but ignore
 * the pointer, and only while commenting or reading notes.
 */
export default function FeedbackTools({
  direction,
  page,
  path,
}: {
  direction: string;
  page: string;
  path: string;
}) {
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [notes, setNotes] = useState<readonly FeedbackNote[]>([]);
  const [hovered, setHovered] = useState<Element | null>(null);
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [confirmingClear, setConfirmingClear] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const commentButton = useRef<HTMLButtonElement>(null);

  useEffect(() => setNotes(loadNotes()), []);

  useEffect(() => {
    setMode((current) => (current.kind === "writing" ? { kind: "idle" } : current));
    setHovered(null);
  }, [path]);

  const update = (next: readonly FeedbackNote[]) => {
    setNotes(next);
    if (!saveNotes(next)) setStatus("Your browser blocked storage. Export before you reload.");
  };

  const stop = useCallback(() => {
    setMode({ kind: "idle" });
    setHovered(null);
    setText("");
    setStatus("");
    setConfirmingClear(false);
    commentButton.current?.focus();
  }, []);

  useEffect(() => {
    if (mode.kind === "idle") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      stop();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [mode.kind, stop]);

  useEffect(() => {
    if (mode.kind !== "picking") return;
    const pageElement = (event: Event) => {
      const element = event.target;
      return element instanceof Element && element.closest(BAR) === null ? element : null;
    };
    const onMove = (event: Event) => setHovered(pageElement(event));
    // Without this a click would focus a field or open a select before it is noted.
    const block = (event: Event) => {
      if (pageElement(event) === null) return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onClick = (event: MouseEvent) => {
      const element = pageElement(event);
      if (element === null) return;
      event.preventDefault();
      event.stopPropagation();
      // A keyboard "click" reports 0,0; treat it as the middle of the element.
      const box = boxOf(element);
      const fromKeyboard = event.detail === 0;
      const x = fromKeyboard ? box.left + box.width / 2 : event.clientX;
      const y = fromKeyboard ? box.top + box.height / 2 : event.clientY;
      setHovered(null);
      setStatus("");
      setMode({ kind: "writing", element, target: describeTarget(element, x, y) });
    };
    window.addEventListener("pointerover", onMove, true);
    window.addEventListener("focusin", onMove, true);
    // Stops things that can be dragged from starting to move.
    const hold = (event: Event) => {
      if (pageElement(event) !== null) event.stopPropagation();
    };
    window.addEventListener("pointerdown", hold, true);
    window.addEventListener("mousedown", block, true);
    window.addEventListener("click", onClick, true);
    document.documentElement.dataset.commenting = "true";
    return () => {
      window.removeEventListener("pointerover", onMove, true);
      window.removeEventListener("focusin", onMove, true);
      window.removeEventListener("pointerdown", hold, true);
      window.removeEventListener("mousedown", block, true);
      window.removeEventListener("click", onClick, true);
      delete document.documentElement.dataset.commenting;
    };
  }, [mode.kind]);

  const writingElement = mode.kind === "writing" ? mode.element : null;
  // The note panel makes the bar taller, so bring the chosen element clear of it.
  useLayoutEffect(() => {
    if (writingElement === null) return;
    textarea.current?.focus({ preventScroll: true });
    const barBottom = document.querySelector(BAR)?.getBoundingClientRect().bottom ?? 0;
    const { top } = writingElement.getBoundingClientRect();
    if (top < barBottom + 16) window.scrollBy({ top: top - barBottom - 16, behavior: "instant" });
  }, [writingElement]);

  const save = () => {
    if (mode.kind !== "writing" || text.trim() === "") return;
    update([
      ...notes,
      {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        direction,
        page,
        path,
        viewport: { width: window.innerWidth, height: window.innerHeight },
        target: mode.target,
        text: text.trim(),
      },
    ]);
    setText("");
    setMode({ kind: "picking" });
    setStatus("Note saved.");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(notesToMarkdown(notes));
      setStatus("Copied as Markdown.");
    } catch {
      setStatus("Copying was blocked. Use Download instead.");
    }
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([notesToMarkdown(notes)], { type: "text/markdown" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "mso-site-prototype-feedback.md";
    link.click();
    URL.revokeObjectURL(url);
    setStatus("Downloaded.");
  };

  const overlayActive = mode.kind !== "idle";
  useViewportTick(overlayActive);

  const outlined = writingElement ?? hovered;
  const outline = overlayActive && outlined?.isConnected ? boxOf(outlined) : null;
  const pins = overlayActive
    ? notes.flatMap((note, index) => {
        if (note.path !== path) return [];
        const element = document.querySelector(note.target.selector);
        if (element === null) return [];
        if (boxOf(element).width === 0) return [];
        return [{ id: note.id, number: index + 1, ...pinPosition(element, note.target) }];
      })
    : [];

  return (
    <>
      <button
        ref={commentButton}
        type="button"
        className={styles.tool}
        aria-label="Comment"
        aria-pressed={mode.kind === "picking" || mode.kind === "writing"}
        onClick={() => {
          if (mode.kind === "picking" || mode.kind === "writing") return stop();
          setStatus("");
          setMode({ kind: "picking" });
        }}
      >
        <MessageSquarePlus aria-hidden size={18} />
        <span>Comment</span>
      </button>
      <button
        type="button"
        className={styles.tool}
        aria-expanded={mode.kind === "notes"}
        aria-label={`Notes, ${notes.length} saved`}
        onClick={() => {
          setStatus("");
          setConfirmingClear(false);
          setMode((current) => ({ kind: current.kind === "notes" ? "idle" : "notes" }));
        }}
      >
        <NotebookText aria-hidden size={18} />
        <span>Notes</span>
        <b className={styles.count}>{notes.length}</b>
      </button>

      {mode.kind === "picking" && (
        <div className={styles.panel}>
          <p role="status">
            {status} Click any part of the page to comment on it. Press Esc to stop.
          </p>
        </div>
      )}

      {mode.kind === "writing" && (
        <form
          className={styles.panel}
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <label htmlFor="prototype-note">
            Note on <strong>{mode.target.label}</strong> in {mode.target.section}
          </label>
          <div className={styles.compose}>
            <textarea
              id="prototype-note"
              ref={textarea}
              rows={2}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) save();
              }}
            />
            <div className={styles.actions}>
              <button type="submit" className={styles.primary} disabled={text.trim() === ""}>
                Save note
              </button>
              <button type="button" onClick={stop}>
                Cancel
              </button>
            </div>
          </div>
        </form>
      )}

      {mode.kind === "notes" && (
        <div className={styles.panel}>
          <div className={styles.panelHead}>
            <p role="status">
              {status ||
                (notes.length === 0
                  ? "No notes yet. Choose Comment, then click any part of the page."
                  : "Notes are kept in this browser until you clear them.")}
            </p>
            {notes.length > 0 && (
              <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={copy}>
                  Copy as Markdown
                </button>
                <button type="button" onClick={download}>
                  Download .md
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmingClear) return setConfirmingClear(true);
                    update([]);
                    setConfirmingClear(false);
                    setStatus("Notes cleared.");
                  }}
                >
                  {confirmingClear ? "Clear all notes?" : "Clear"}
                </button>
              </div>
            )}
          </div>
          {notes.length > 0 && (
            <ol className={styles.notes}>
              {notes.map((note, index) => (
                <li key={note.id}>
                  <b className={styles.count}>{index + 1}</b>
                  <div>
                    <p className={styles.noteText}>{note.text}</p>
                    <p className={styles.noteMeta}>
                      {note.direction}, {note.page}, {note.target.section}. {note.target.label}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete note ${index + 1}`}
                    onClick={() => update(notes.filter((other) => other.id !== note.id))}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {overlayActive &&
        createPortal(
          <div className={styles.overlay} aria-hidden>
            {outline !== null && <div className={styles.outline} style={{ ...outline }} />}
            {pins.map((pin) => (
              <b key={pin.id} className={styles.pin} style={{ top: pin.top, left: pin.left }}>
                {pin.number}
              </b>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
