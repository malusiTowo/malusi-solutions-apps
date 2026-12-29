import { Either, Schema } from "effect";

export const FeedbackNote = Schema.Struct({
  id: Schema.String,
  createdAt: Schema.String,
  direction: Schema.String,
  page: Schema.String,
  path: Schema.String,
  viewport: Schema.Struct({ width: Schema.Number, height: Schema.Number }),
  target: Schema.Struct({
    section: Schema.String,
    label: Schema.String,
    selector: Schema.String,
    /** Where in the element the click landed, as percentages. */
    x: Schema.Number,
    y: Schema.Number,
  }),
  text: Schema.String,
});

export type FeedbackNote = typeof FeedbackNote.Type;
export type FeedbackTarget = FeedbackNote["target"];

export const STORAGE_KEY = "mso-site:prototype-notes";

const decodeNotes = Schema.decodeUnknownEither(Schema.parseJson(Schema.Array(FeedbackNote)));

/** Unreadable storage counts as empty: losing the overlay is worse than losing old notes. */
export const parseNotes = (stored: string | null): readonly FeedbackNote[] =>
  stored === null ? [] : Either.getOrElse(decodeNotes(stored), () => []);

const quote = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => `> ${line}`.trimEnd())
    .join("\n");

const inlineCode = (text: string) => `\`${text.replaceAll("`", "'")}\``;

const groupBy = (notes: readonly FeedbackNote[], key: (note: FeedbackNote) => string) => {
  const groups = new Map<string, FeedbackNote[]>();
  for (const note of notes) {
    const group = groups.get(key(note));
    if (group) group.push(note);
    else groups.set(key(note), [note]);
  }
  return groups;
};

const noteToMarkdown = (note: FeedbackNote, index: number) => {
  const { target, viewport } = note;
  const device = viewport.width < 768 ? "mobile" : "desktop";
  return [
    `${index + 1}. **${target.section}** — ${target.label}`,
    "",
    quote(note.text),
    "",
    `- Element: ${inlineCode(target.selector)} (${target.x}% across, ${target.y}% down)`,
    `- Viewport: ${viewport.width}×${viewport.height} (${device})`,
    `- Noted: ${note.createdAt}`,
  ].join("\n");
};

export const notesToMarkdown = (notes: readonly FeedbackNote[]): string => {
  const lines = [
    "# Malusi Solutions website prototype: feedback",
    "",
    `${notes.length} ${notes.length === 1 ? "note" : "notes"}`,
  ];
  for (const [direction, inDirection] of groupBy(notes, (note) => note.direction)) {
    lines.push("", `## Direction: ${direction}`);
    for (const [page, onPage] of groupBy(inDirection, (note) => note.page)) {
      lines.push("", `### ${page} (${inlineCode(onPage[0]?.path ?? "")})`);
      for (const [index, note] of onPage.entries()) lines.push("", noteToMarkdown(note, index));
    }
  }
  return `${lines.join("\n")}\n`;
};
