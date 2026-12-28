import { Schema } from "effect";

export const NoteTarget = Schema.Struct({
  /** Path of the page the element is on, e.g. `/prototype/gallery/photography`. */
  path: Schema.String,
  /** CSS path from the prototype page root to the element. */
  selector: Schema.String,
  /** Human-readable hint: tag name plus the start of its text or label. */
  label: Schema.String,
  viewport: Schema.String,
});
export type NoteTarget = typeof NoteTarget.Type;

export const Note = Schema.Struct({
  id: Schema.String,
  comment: Schema.String,
  createdAt: Schema.String,
  target: NoteTarget,
});
export type Note = typeof Note.Type;

const StoredNotes = Schema.parseJson(Schema.Array(Note));

/** Read notes back from storage; anything unreadable counts as no notes. */
export const parseNotes = (stored: string | null): ReadonlyArray<Note> => {
  const result = Schema.decodeUnknownEither(StoredNotes)(stored);
  return result._tag === "Right" ? result.right : [];
};

export const serializeNotes = (notes: ReadonlyArray<Note>): string =>
  JSON.stringify(notes, null, 2);

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim();
const code = (value: string) => `\`${oneLine(value).replaceAll("`", "'")}\``;

/** Notes grouped by page, ready to paste into a chat or an issue. */
export const notesToMarkdown = (notes: ReadonlyArray<Note>): string => {
  const paths = [...new Set(notes.map((note) => note.target.path))];
  const sections = paths.map((path) => {
    const lines = notes
      .filter((note) => note.target.path === path)
      .map(
        ({ comment, target }, index) =>
          `${index + 1}. ${comment.trim().replace(/\n/g, "\n   ")}\n` +
          `   - Element: ${code(target.label)}\n` +
          `   - Selector: ${code(target.selector)}\n` +
          `   - Viewport: ${target.viewport}`,
      );
    return `## ${path}\n\n${lines.join("\n")}`;
  });
  return `# Prototype notes\n\n${sections.join("\n\n")}\n`;
};
