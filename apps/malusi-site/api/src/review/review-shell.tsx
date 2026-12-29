"use client";

import { useMachine } from "@xstate/react";
import Link from "next/link";
import { type ReactNode, useEffect, useRef } from "react";
import { describeElement } from "~/notes/describe-element";
import { parseNotes, serializeNotes } from "~/notes/note";
import { notesMachine } from "~/notes/notes.machine";
import { NotesPanel } from "./notes-panel";
import s from "./review.module.css";
import { Switcher } from "./switcher";

const STORAGE_KEY = "malusi-site.prototype-notes";
const MARK = "data-note-mark";

const clearMark = (root: Element) => root.querySelector(`[${MARK}]`)?.removeAttribute(MARK);

/**
 * Chrome around every prototype page: the direction switcher and the notes overlay.
 * Both sit in the document flow and push the page aside, so nothing here can ever
 * cover a control that belongs to the design being reviewed.
 */
export function ReviewShell({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  const [state, send] = useMachine(notesMachine);
  const { notes, restored } = state.context;
  const picking = state.matches("picking");
  const expanded = !state.matches("idle");

  useEffect(() => {
    const restore = () => {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(STORAGE_KEY);
      } catch {
        // Storage can be blocked; notes then last until the page is closed.
      }
      send({ type: "RESTORE", notes: parseNotes(stored) });
    };
    // Another tab may be reviewing a different direction; keep both lists the same.
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) restore();
    };
    restore();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [send]);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(STORAGE_KEY, serializeNotes(notes));
    } catch {
      // See above: unsaved, but still listed and exportable.
    }
  }, [notes, restored]);

  useEffect(() => {
    const root = page.current;
    if (!root || !picking) return;
    const mark = (event: Event) => {
      if (!(event.target instanceof Element) || event.target === root) return;
      clearMark(root);
      event.target.setAttribute(MARK, "");
    };
    // Capture phase, so the page's own links and buttons never see the click.
    // Enter on a focused control arrives here as a click too.
    const pick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (!(event.target instanceof Element) || event.target === root) return;
      mark(event);
      send({ type: "PICKED", target: describeElement(root, event.target) });
    };
    // Dragging a window or a tile must not start underneath a pick.
    const hold = (event: Event) => event.stopPropagation();
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") send({ type: "CANCEL" });
    };
    root.addEventListener("pointerover", mark, true);
    root.addEventListener("focusin", mark, true);
    root.addEventListener("pointerdown", hold, true);
    root.addEventListener("click", pick, true);
    window.addEventListener("keydown", cancel);
    return () => {
      root.removeEventListener("pointerover", mark, true);
      root.removeEventListener("focusin", mark, true);
      root.removeEventListener("pointerdown", hold, true);
      root.removeEventListener("click", pick, true);
      window.removeEventListener("keydown", cancel);
    };
  }, [picking, send]);

  const marking = picking || state.matches("composing");
  useEffect(() => {
    if (!marking && page.current) clearMark(page.current);
  }, [marking]);

  const showElement = (selector: string) => {
    const root = page.current;
    const element = root?.querySelector(`:scope > ${selector}`);
    if (!root || !element) return;
    clearMark(root);
    element.setAttribute(MARK, "");
    element.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  return (
    <div className={s.shell}>
      <header className={s.bar} aria-label="Prototype controls">
        <Link href="/prototype" className={s.home}>
          <span className={s.homeLong}>Prototype</span>
          <span className={s.homeShort}>All</span>
        </Link>
        <Switcher />
        <button
          type="button"
          className={s.toggle}
          aria-expanded={expanded}
          aria-controls="notes-panel"
          onClick={() => send({ type: expanded ? "COLLAPSE" : "OPEN" })}
        >
          Notes{notes.length > 0 && ` ${notes.length}`}
        </button>
      </header>
      <div className={s.body} data-expanded={expanded || undefined}>
        {expanded && <NotesPanel state={state} send={send} onShow={showElement} />}
        <div ref={page} className={s.page} data-picking={picking || undefined}>
          {children}
        </div>
      </div>
    </div>
  );
}
