import { type Placeholder as PlaceholderValue, placeholderText } from "@mso-site/core/content";

export function Placeholder({ value }: { value: PlaceholderValue }) {
  return <span className="placeholder">{placeholderText(value)}</span>;
}

/** The placeholder plus a note on what the finished copy should cover. */
export function PlaceholderBlock({ value }: { value: PlaceholderValue }) {
  return (
    <>
      <span className="placeholder">{placeholderText(value)}</span>
      {value.hint !== undefined && <span className="placeholder-hint">{value.hint}</span>}
    </>
  );
}

export function DraftNote({ children = "Draft copy" }: { children?: string }) {
  return <p className="draft-note">[{children} — Malusi to confirm]</p>;
}
