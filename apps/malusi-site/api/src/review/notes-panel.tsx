"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { ActorRefFrom, SnapshotFrom } from "xstate";
import { type Note, type NoteTarget, notesToMarkdown, serializeNotes } from "~/notes/note";
import type { notesMachine } from "~/notes/notes.machine";
import s from "./review.module.css";

type Send = ActorRefFrom<typeof notesMachine>["send"];

const download = (name: string, type: string, body: string) => {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = Object.assign(document.createElement("a"), { href: url, download: name });
  link.click();
  URL.revokeObjectURL(url);
};

function Composer({ draft, send }: { draft: NoteTarget; send: Send }) {
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "");
    send({
      type: "SAVE",
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      comment,
    });
  };
  return (
    <form onSubmit={save} className={s.composer}>
      <p className={s.target}>{draft.label}</p>
      <label htmlFor="note-comment">What should change here?</label>
      <textarea id="note-comment" name="comment" rows={4} required autoFocus />
      <div className={s.actions}>
        <button type="submit" className={s.primary}>
          Save note
        </button>
        <button type="button" onClick={() => send({ type: "PICK" })}>
          Pick again
        </button>
        <button type="button" onClick={() => send({ type: "CANCEL" })}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function NoteEntry({
  note,
  send,
  onShow,
}: {
  note: Note;
  send: Send;
  onShow: (selector: string) => void;
}) {
  const here = usePathname() === note.target.path;
  return (
    <li className={s.note}>
      <p>{note.comment}</p>
      <p className={s.target}>
        {note.target.path.replace("/prototype/", "")} · {note.target.label}
      </p>
      <div className={s.noteActions}>
        {here ? (
          <button type="button" onClick={() => onShow(note.target.selector)}>
            Show
          </button>
        ) : (
          <Link href={note.target.path}>Go to page</Link>
        )}
        <button type="button" onClick={() => send({ type: "DELETE", id: note.id })}>
          Delete
        </button>
      </div>
    </li>
  );
}

function Exports({ notes }: { notes: ReadonlyArray<Note> }) {
  const [copied, setCopied] = useState<"yes" | "failed">();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(notesToMarkdown(notes));
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  };
  return (
    <div className={s.actions}>
      <button type="button" onClick={copy}>
        Copy all
      </button>
      <button
        type="button"
        onClick={() => download("prototype-notes.md", "text/markdown", notesToMarkdown(notes))}
      >
        Download .md
      </button>
      <button
        type="button"
        onClick={() => download("prototype-notes.json", "application/json", serializeNotes(notes))}
      >
        Download .json
      </button>
      <p role="status" className={s.status}>
        {copied === "yes" && "Copied as Markdown."}
        {copied === "failed" && "The browser blocked copying. Download the file instead."}
      </p>
    </div>
  );
}

export function NotesPanel({
  state,
  send,
  onShow,
}: {
  state: SnapshotFrom<typeof notesMachine>;
  send: Send;
  onShow: (selector: string) => void;
}) {
  const { notes, draft } = state.context;
  return (
    <aside id="notes-panel" className={s.panel} aria-label="Notes">
      {state.matches("picking") && (
        <div className={s.picking}>
          <p role="status">Click anything on the page to leave a note on it.</p>
          <button type="button" onClick={() => send({ type: "CANCEL" })}>
            Cancel
          </button>
        </div>
      )}
      {state.matches("composing") && draft && <Composer draft={draft} send={send} />}
      {state.matches("notes") && (
        <>
          <button type="button" className={s.primary} onClick={() => send({ type: "PICK" })}>
            Add a note
          </button>
          {notes.length === 0 ? (
            <p className={s.target}>
              No notes yet. Add one, then copy or download the list to share it. Notes are kept in
              this browser only.
            </p>
          ) : (
            <>
              <ol className={s.notes}>
                {notes.map((note) => (
                  <NoteEntry key={note.id} note={note} send={send} onShow={onShow} />
                ))}
              </ol>
              <Exports notes={notes} />
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Delete all ${notes.length} notes?`)) send({ type: "CLEAR" });
                }}
              >
                Delete all
              </button>
            </>
          )}
        </>
      )}
    </aside>
  );
}
