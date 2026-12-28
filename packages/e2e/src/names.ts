/**
 * Predictable, filesystem-safe artifact names:
 * `<app>-<flow>-<viewport>.webm` and `<app>-<flow>-<viewport>-<name>.png`.
 * Output is lowercase ASCII letters, digits and single hyphens only, so no name
 * can carry a separator, `..`, or a leading dot.
 */

export const SEGMENT_MAX = 48;
export const BASENAME_MAX = 160;
const FALLBACK = "untitled";

/** Strips leading and trailing hyphens in one linear pass (no backtracking regex). */
function trimHyphens(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s[start] === "-") start++;
  while (end > start && s[end - 1] === "-") end--;
  return s.slice(start, end);
}

export function slugify(input: string, max = SEGMENT_MAX): string {
  const collapsed = String(input)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");
  const slug = trimHyphens(trimHyphens(collapsed).slice(0, Math.max(1, max)));
  return slug.length > 0 ? slug : FALLBACK;
}

export interface ArtifactNameParts {
  readonly app: string;
  readonly flow: string;
  readonly viewport: string;
  /** Key-screen name; omitted for videos. */
  readonly name?: string;
}

export function artifactBaseName(parts: ArtifactNameParts): string {
  const segments = [parts.app, parts.flow, parts.viewport, parts.name]
    .filter((s): s is string => s !== undefined)
    .map((s) => slugify(s));
  return slugify(segments.join("-"), BASENAME_MAX);
}

export const KEY_SCREEN_PREFIX = "key-screen:";

export function keyScreenFileName(parts: ArtifactNameParts & { readonly name: string }): string {
  return `${artifactBaseName(parts)}.png`;
}

export function videoFileName(parts: Omit<ArtifactNameParts, "name">): string {
  return `${artifactBaseName(parts)}.webm`;
}

const EXTENSION = /^\.[a-z0-9]{1,8}$/;

/**
 * Claims `<base><ext>`, or `<base>-2<ext>`, `<base>-3<ext>`… if taken. `taken`
 * is mutated so a run of calls never hands out the same name twice.
 */
export function claimUniqueName(base: string, ext: string, taken: Set<string>): string {
  if (!EXTENSION.test(ext)) throw new Error(`refusing artifact extension ${JSON.stringify(ext)}`);
  const safeBase = slugify(base, BASENAME_MAX);
  let candidate = `${safeBase}${ext}`;
  for (let n = 2; taken.has(candidate); n++) candidate = `${safeBase}-${n}${ext}`;
  taken.add(candidate);
  return candidate;
}
