/**
 * Repeatable randomness for decorative art. The server and the browser must draw the same
 * picture, so nothing decorative may use `Math.random`.
 */
export const seeded = (seed: number): (() => number) => {
  let state = (seed + 1) * 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};

/** Short, stable numbers for SVG attributes, identical on server and client. */
export const round = (value: number): number => Math.round(value * 10) / 10;

/** `items[index]`, wrapping, for palettes and motif lists that outlast their length. */
export const cycle = <T>(items: readonly [T, ...ReadonlyArray<T>], index: number): T =>
  items[((index % items.length) + items.length) % items.length] ?? items[0];
