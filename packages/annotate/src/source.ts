import { Option, Schema } from "effect";
import { SourceLocation } from "./schema";

const decodeSource = Schema.decodeUnknownOption(SourceLocation, { onExcessProperty: "error" });

const numeric = (part: string | undefined): part is string =>
  part !== undefined && /^\d{1,7}$/.test(part);

/**
 * Parse a `data-source` value (`path/to/file.tsx:12`, optionally `:column`). Anything
 * malformed — or a path that could climb out of the repo — yields `undefined`, so the
 * note is saved without a source rather than with a misleading one.
 */
export function parseSourceAttribute(value: string | null | undefined): SourceLocation | undefined {
  if (!value) return undefined;
  // Split from the end instead of matching one regex: values come from the page, and
  // a lazy `(.+?):(\d+)` backtracks on long runs of ":1".
  const parts = value.trim().split(":");
  let column: string | undefined;
  if (parts.length >= 3 && numeric(parts.at(-1)) && numeric(parts.at(-2))) column = parts.pop();
  const line = parts.pop();
  const file = parts.join(":");
  if (!numeric(line) || file === "") return undefined;
  return Option.getOrUndefined(
    decodeSource({
      file,
      line: Number(line),
      ...(column === undefined ? {} : { column: Number(column) }),
    }),
  );
}

export function formatSource(source: SourceLocation): string {
  return `${source.file}:${source.line}${source.column === undefined ? "" : `:${source.column}`}`;
}
