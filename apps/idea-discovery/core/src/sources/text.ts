/** Normalisation shared by every connector. Output is plain text only. */

export const EXCERPT_MAX = 600;
export const QUOTE_MAX = 240;

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export const decodeEntities = (text: string): string =>
  text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n =
        code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });

/** Strip markup and control characters, collapse whitespace. */
export const toPlainText = (raw: string): string =>
  decodeEntities(
    raw
      .replace(/<p>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]*>/g, " "),
  )
    // oxlint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();

export const truncate = (text: string, max: number): string => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
};

export const excerpt = (raw: string, max = EXCERPT_MAX): string =>
  truncate(toPlainText(raw).replace(/\n+/g, " "), max);

/** FNV-1a over normalised text — isomorphic, no crypto dependency, good enough for dedupe. */
export const contentHash = (text: string): string => {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
};

const STOPWORDS = new Set(
  (
    "a an and are as at be been but by can could did do does doing for from had has have " +
    "how i if in into is it its just like me my no not of on or our out so some than that " +
    "the their them then there these they this to too up us very was we were what when " +
    "where which who why will with would you your about all also any app because get got " +
    "really much more most one only other over same should such use used using want way " +
    "even still make made every time thing things need ive im dont cant doesnt isnt its see"
  ).split(" "),
);

export const tokenize = (text: string): ReadonlyArray<string> =>
  text
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w))
    .map((w) => (w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
