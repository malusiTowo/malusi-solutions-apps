import { Option, Schema } from "effect";
import { SourceLocation } from "./schema";

const decodeSource = Schema.decodeUnknownOption(SourceLocation, { onExcessProperty: "error" });

/**
 * Parse a `data-source` value (`path/to/file.tsx:12`, optionally `:column`). Anything
 * malformed — or a path that could climb out of the repo — yields `undefined`, so the
 * note is saved without a source rather than with a misleading one.
 */
export function parseSourceAttribute(value: string | null | undefined): SourceLocation | undefined {
  if (!value) return undefined;
  const match = /^(.+?):(\d+)(?::(\d+))?$/.exec(value.trim());
  if (!match) return undefined;
  const [, file, line, column] = match;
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
