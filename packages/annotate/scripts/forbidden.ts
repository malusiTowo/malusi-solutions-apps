import { OVERLAY_MARKER } from "../src/overlay-marker";
import { STORE_MARKER } from "../src/server/fs";

export interface ForbiddenPattern {
  readonly name: string;
  readonly pattern: RegExp;
}

/**
 * Strings that must never appear in production output. Each one only exists in dev-only
 * code: the overlay's root marker, the store's lock-file marker, and the `file.tsx:line`
 * values the dev transforms stamp (stored separately from the attribute name in Hermes
 * bytecode, which is why the value is matched rather than `data-source="…"`).
 */
export const forbiddenPatterns: ReadonlyArray<ForbiddenPattern> = [
  { name: "annotate overlay", pattern: new RegExp(OVERLAY_MARKER) },
  { name: "annotate store", pattern: new RegExp(STORE_MARKER) },
  {
    name: "data-source tag",
    pattern: /(?:^|[^\w/])(?:apps|packages|tooling)\/[\w.@()[\]-]+(?:\/[\w.@()[\]-]+)*\.[jt]sx:\d+/,
  },
];

/** Names of the forbidden patterns found in `content`. */
export function findForbidden(content: string): ReadonlyArray<string> {
  return forbiddenPatterns.filter(({ pattern }) => pattern.test(content)).map(({ name }) => name);
}
