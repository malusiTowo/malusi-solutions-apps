import { seeded } from "../../lib/seeded";

export const COLUMNS = 12;
export const CLOTHS = 5;

export const motifs = [
  "quarter",
  "arcs",
  "half",
  "rings",
  "dot",
  "leaf",
  "geese",
  "stripes",
  "cross",
  "checks",
] as const;
export type Motif = (typeof motifs)[number];

export interface Patch {
  readonly motif: Motif;
  /** Quarter turns. */
  readonly turn: number;
  readonly ground: number;
  readonly figure: number;
  readonly accent: number;
}

/** The patch sewn at `place` in shuffle number `shuffle`. */
export const patchAt = (place: number, shuffle: number): Patch => {
  const random = seeded(place * 7919 + shuffle * 104_729);
  const pick = (count: number) => Math.floor(random() * count);
  const ground = pick(CLOTHS);
  // Stepping round the cloths from the ground keeps all three colours different.
  const figure = (ground + 1 + pick(CLOTHS - 1)) % CLOTHS;
  const others = [0, 1, 2, 3, 4].filter((cloth) => cloth !== ground && cloth !== figure);
  return {
    motif: motifs[pick(motifs.length)] ?? "quarter",
    turn: pick(4),
    ground: ground + 1,
    figure: figure + 1,
    accent: (others[pick(others.length)] ?? 0) + 1,
  };
};

export interface Fit {
  /** Rows of cells the pictures take. */
  readonly height: number;
  /** Columns per picture; always adds up to the full width. */
  readonly widths: ReadonlyArray<number>;
}

/**
 * Sizes a row of pictures in whole cells with no gap left over: as tall as brings their
 * shapes closest to the full width, then the odd columns to whichever lost most.
 */
export const fitRow = (ratios: ReadonlyArray<number>): Fit => {
  if (ratios.length === 0) return { height: 0, widths: [] };
  const total = ratios.reduce((sum, ratio) => sum + ratio, 0);
  const exact = ratios.map((ratio) => (ratio / total) * COLUMNS);
  const widths = exact.map((width) => Math.max(1, Math.floor(width)));
  let spare = COLUMNS - widths.reduce((sum, width) => sum + width, 0);
  while (spare > 0) {
    const lost = exact.map((width, index) => width - (widths[index] ?? 0));
    const index = lost.indexOf(Math.max(...lost));
    widths[index] = (widths[index] ?? 0) + 1;
    spare -= 1;
  }
  return { height: Math.min(Math.max(Math.round(COLUMNS / total), 2), 6), widths };
};

/** Cells per letter: short words are set in tiles two cells wide. */
export const letterSpan = (word: string): 1 | 2 => (word.length * 2 <= COLUMNS ? 2 : 1);

/** Empty columns after a word's last line of tiles, to be filled with patches. */
export const leftover = (length: number, span: number, columns = COLUMNS): number =>
  (columns - ((length * span) % columns)) % columns;
