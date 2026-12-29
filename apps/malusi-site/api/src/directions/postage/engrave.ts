import { cycle, round } from "../../lib/seeded";

export const STAMP = { width: 300, height: 360 } as const;

interface Pattern {
  readonly turns: number;
  readonly swings: number;
  readonly depth: number;
}

/** `turns` and `swings` share no factor, so the line only meets itself after the last turn. */
const patterns: readonly [Pattern, ...ReadonlyArray<Pattern>] = [
  { turns: 5, swings: 33, depth: 0.2 },
  { turns: 4, swings: 35, depth: 0.26 },
  { turns: 5, swings: 42, depth: 0.17 },
  { turns: 7, swings: 30, depth: 0.3 },
  { turns: 4, swings: 43, depth: 0.23 },
];

export const ROSETTES = patterns.length;

/**
 * An engine-turned rosette, the fine line work of banknotes and stamps: one closed curve
 * whose radius swings while it goes round, so it crosses itself into a net. Radius 100.
 */
export const rosette = (index: number): string => {
  const { turns, swings, depth } = cycle(patterns, index);
  const count = swings * 5;
  const points = Array.from({ length: count }, (_, step) => {
    const around = (step / count) * Math.PI * 2;
    const reach = 100 * (1 - depth + depth * Math.cos(around * swings));
    return { x: Math.cos(around * turns) * reach, y: Math.sin(around * turns) * reach };
  });
  // Curving through the midpoints keeps the line smooth at any size.
  const middles = points.map(({ x, y }, step) => {
    const next = points[(step + 1) % count] ?? { x, y };
    return `${round((x + next.x) / 2)} ${round((y + next.y) / 2)}`;
  });
  const curves = points.map(({ x, y }, step) => `Q${round(x)} ${round(y)} ${middles[step]}`);
  return `M${middles[count - 1]}${curves.join("")}`;
};

/** Straight engraved shading: lines whose spacing tightens towards the bottom. */
export const shading = (width: number, height: number, lines = 30): string =>
  Array.from({ length: lines }, (_, line) => {
    const y = round(height * (1 - (1 - (line + 0.5) / lines) ** 1.5));
    return `M0 ${y}H${width}`;
  }).join("");

/** The wavy bars of a machine postmark. */
export const cancelBars = (length: number, bars = 6): string =>
  Array.from({ length: bars }, (_, bar) => {
    const waves = Array.from(
      { length: Math.ceil(length / 40) },
      (_, wave) => `q10 ${wave % 2 ? 11 : -11} 20 0t20 0`,
    ).join("");
    return `M0 ${bar * 15 + 8}${waves}`;
  }).join("");
