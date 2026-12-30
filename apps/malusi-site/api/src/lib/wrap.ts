/** The position `index` lands on when stepping past either end of `count` entries. */
export const wrap = (index: number, count: number): number => ((index % count) + count) % count;
