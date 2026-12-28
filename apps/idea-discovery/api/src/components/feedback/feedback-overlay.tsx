"use client";

import { palette } from "@repo/design/tokens";
import { Copy, Download, MessageSquarePlus, Trash2, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DirectionMeta, type Direction } from "~/design/directions";
import { useDirection } from "../shell/direction-switcher";
import {
  describeElement,
  type FeedbackNote,
  loadNotes,
  notesToMarkdown,
  saveNotes,
  selectorFor,
} from "./notes";

/**
 * Dev-only point-and-comment overlay. "Add note" enters pick mode: hover outlines
 * the element under the pointer, a click pins a note to it (stored with its route,
 * CSS path and the active visual direction). The panel lists every note and exports
 * them as Markdown. Rendered only outside production builds.
 */

const PIN = palette.pink;
const UI_ATTR = "data-feedback-ui";

interface Draft {
  readonly selector: string;
  readonly element: string;
  readonly relX: number;
  readonly relY: number;
  readonly pageX: number;
  readonly pageY: number;
  readonly x: number;
  readonly y: number;
}

const isOverlay = (el: Element | null) => !!el?.closest(`[${UI_ATTR}]`);

export function FeedbackOverlay() {
  const pathname = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const route = search.size ? `${pathname}?${search.toString()}` : pathname;
  const direction = useDirection();

  const [notes, setNotes] = useState<FeedbackNote[]>([]);
  const [picking, setPicking] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [hover, setHover] = useState<DOMRect | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [, setTick] = useState(0);
  const [flash, setFlash] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => setNotes(loadNotes()), []);
  const persist = useCallback((next: FeedbackNote[]) => {
    setNotes(next);
    saveNotes(next);
  }, []);

  // Keep pins attached to their elements as the page scrolls, resizes or re-renders.
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    window.addEventListener("scroll", bump, true);
    window.addEventListener("resize", bump);
    const interval = setInterval(bump, 600);
    return () => {
      window.removeEventListener("scroll", bump, true);
      window.removeEventListener("resize", bump);
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (!picking) {
      setHover(null);
      return;
    }
    const targetAt = (e: MouseEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      return el && !isOverlay(el) ? el : null;
    };
    const onMove = (e: MouseEvent) => setHover(targetAt(e)?.getBoundingClientRect() ?? null);
    const swallow = (e: MouseEvent) => {
      if (!targetAt(e)) return;
      e.preventDefault();
      e.stopPropagation();
    };
    const onClick = (e: MouseEvent) => {
      const el = targetAt(e);
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      setDraft({
        selector: selectorFor(el),
        element: describeElement(el),
        relX: rect.width ? (e.clientX - rect.left) / rect.width : 0,
        relY: rect.height ? (e.clientY - rect.top) / rect.height : 0,
        pageX: e.pageX,
        pageY: e.pageY,
        x: e.clientX,
        y: e.clientY,
      });
      setPicking(false);
      setText("");
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(false);
    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("mousedown", swallow, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("mousedown", swallow, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [picking]);

  useEffect(() => {
    if (draft) textareaRef.current?.focus();
  }, [draft]);

  const saveDraft = () => {
    if (!draft || !text.trim()) return;
    const n = notes.reduce((max, x) => Math.max(max, x.n), 0) + 1;
    persist([
      ...notes,
      {
        id: crypto.randomUUID(),
        n,
        route,
        direction: DirectionMeta[direction as Direction]?.name ?? direction,
        selector: draft.selector,
        element: draft.element,
        relX: draft.relX,
        relY: draft.relY,
        pageX: draft.pageX,
        pageY: draft.pageY,
        text: text.trim(),
        createdAt: new Date().toISOString(),
      },
    ]);
    setDraft(null);
    setPanelOpen(true);
  };

  const markdown = useMemo(() => notesToMarkdown(notes), [notes]);
  const copy = async () => {
    await navigator.clipboard.writeText(markdown).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([markdown], { type: "text/markdown" }));
    const a = Object.assign(document.createElement("a"), {
      href: url,
      download: `idea-discovery-feedback-${new Date().toISOString().slice(0, 10)}.md`,
    });
    a.click();
    URL.revokeObjectURL(url);
  };

  const pinPosition = (note: FeedbackNote) => {
    let el: Element | null = null;
    try {
      el = document.querySelector(note.selector);
    } catch {
      el = null;
    }
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width || r.height)
        return {
          x: r.left + note.relX * r.width,
          y: r.top + note.relY * r.height,
          detached: false,
        };
    }
    return { x: note.pageX - window.scrollX, y: note.pageY - window.scrollY, detached: true };
  };

  const goTo = (note: FeedbackNote) => {
    if (note.route !== route) router.push(note.route);
    setFlash(note.id);
    setTimeout(
      () => {
        try {
          document
            .querySelector(note.selector)
            ?.scrollIntoView({ block: "center", behavior: "smooth" });
        } catch {
          // Selector no longer valid on this page.
        }
      },
      note.route !== route ? 600 : 0,
    );
    setTimeout(() => setFlash(null), 2200);
  };

  const here = notes.filter((n) => n.route === route);

  return (
    <div {...{ [UI_ATTR]: "" }} className="font-sans">
      {picking && hover && (
        <div
          className="pointer-events-none fixed z-[9998] rounded-[3px] transition-all duration-75"
          style={{
            left: hover.left - 2,
            top: hover.top - 2,
            width: hover.width + 4,
            height: hover.height + 4,
            outline: `2px solid ${PIN}`,
            background: `${PIN}14`,
          }}
        />
      )}
      {picking && (
        <div
          className="fixed left-1/2 top-3 z-[9999] -translate-x-1/2 rounded-full px-4 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{ background: PIN }}
        >
          Click any element to pin a note · Esc to stop
        </div>
      )}

      {here.map((note) => {
        const p = pinPosition(note);
        return (
          <button
            key={note.id}
            type="button"
            onClick={() => setPanelOpen(true)}
            title={note.text}
            className="fixed z-[9997] grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[11px] font-bold text-white shadow-[0_2px_8px_rgba(0,0,0,0.35)] transition-transform hover:scale-110"
            style={{
              left: p.x,
              top: p.y,
              background: PIN,
              opacity: p.detached ? 0.6 : 1,
              outline: flash === note.id ? `4px solid ${PIN}55` : undefined,
            }}
          >
            {note.n}
          </button>
        );
      })}

      {draft && (
        <div
          className="fixed z-[9999] w-80 rounded-xl border border-black/10 bg-white p-3 text-[#111] shadow-[0_12px_40px_rgba(0,0,0,0.28)]"
          style={{
            left: Math.min(draft.x + 12, window.innerWidth - 336),
            top: Math.min(draft.y + 12, window.innerHeight - 220),
          }}
        >
          <p className="mb-2 truncate text-xs text-[#555]">On {draft.element}</p>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) saveDraft();
              if (e.key === "Escape") setDraft(null);
            }}
            rows={4}
            placeholder="What should change here?"
            className="w-full resize-none rounded-md border border-black/15 bg-white p-2 text-sm text-[#111] placeholder:text-[#888] focus:outline-none"
            style={{ caretColor: PIN }}
          />
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[11px] text-[#777]">⌘/Ctrl + Enter to save</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="rounded-md px-2.5 py-1 text-xs text-[#444] hover:bg-black/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveDraft}
                disabled={!text.trim()}
                className="rounded-md px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
                style={{ background: PIN }}
              >
                Save note
              </button>
            </div>
          </div>
        </div>
      )}

      {panelOpen && (
        <aside className="fixed bottom-20 right-5 z-[9996] flex max-h-[70vh] w-[380px] flex-col overflow-hidden rounded-xl border border-black/10 bg-white text-[#111] shadow-[0_16px_48px_rgba(0,0,0,0.3)]">
          <header className="flex items-center justify-between border-b border-black/10 px-4 py-3">
            <div>
              <p className="text-sm font-semibold">Feedback notes</p>
              <p className="text-xs text-[#666]">
                {notes.length} total · {here.length} on this page · stored in this browser
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPanelOpen(false)}
              aria-label="Close notes"
              className="rounded-md p-1 text-[#555] hover:bg-black/5"
            >
              <X className="size-4" />
            </button>
          </header>
          <div className="flex gap-2 border-b border-black/10 px-4 py-2">
            <button
              type="button"
              onClick={copy}
              disabled={!notes.length}
              className="inline-flex items-center gap-1.5 rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-40"
            >
              <Copy className="size-3.5" /> {copied ? "Copied" : "Copy as Markdown"}
            </button>
            <button
              type="button"
              onClick={download}
              disabled={!notes.length}
              className="inline-flex items-center gap-1.5 rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5 disabled:opacity-40"
            >
              <Download className="size-3.5" /> .md
            </button>
            <button
              type="button"
              onClick={() => window.confirm("Delete every feedback note?") && persist([])}
              disabled={!notes.length}
              className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-[#a3301f] hover:bg-[#a3301f]/10 disabled:opacity-40"
            >
              <Trash2 className="size-3.5" /> Clear
            </button>
          </div>
          <ol className="min-h-0 flex-1 divide-y divide-black/5 overflow-y-auto">
            {notes.length === 0 && (
              <li className="px-4 py-6 text-center text-xs text-[#666]">
                No notes yet. Use “Add note” and click anything on the page.
              </li>
            )}
            {notes.map((note) => (
              <li key={note.id} className="group px-4 py-3">
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold text-white"
                    style={{ background: PIN }}
                  >
                    {note.n}
                  </span>
                  <button
                    type="button"
                    onClick={() => goTo(note)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="whitespace-pre-wrap text-sm">{note.text}</p>
                    <p className="mt-1 truncate text-[11px] text-[#666]">
                      {note.route} · {note.direction} · {note.element}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => persist(notes.filter((n) => n.id !== note.id))}
                    aria-label={`Delete note ${note.n}`}
                    className="rounded p-1 text-[#999] opacity-0 hover:bg-black/5 hover:text-[#a3301f] group-hover:opacity-100"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </aside>
      )}

      <div className="fixed bottom-5 right-5 z-[9996] flex items-center gap-2">
        <button
          type="button"
          onClick={() => setPanelOpen((o) => !o)}
          className="rounded-full border border-black/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#111] shadow-[0_6px_20px_rgba(0,0,0,0.25)] hover:bg-[#f6f6f6]"
        >
          Notes · {notes.length}
        </button>
        <button
          type="button"
          onClick={() => {
            setDraft(null);
            setPicking((p) => !p);
          }}
          aria-pressed={picking}
          className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.25)]"
          style={{ background: picking ? "#111" : PIN }}
        >
          <MessageSquarePlus className="size-3.5" aria-hidden />
          {picking ? "Picking… (Esc)" : "Add note"}
        </button>
      </div>
    </div>
  );
}
