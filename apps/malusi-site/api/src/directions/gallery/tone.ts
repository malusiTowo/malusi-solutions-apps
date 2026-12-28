import type { CSSProperties } from "react";

const TONES = 6;

/** A stable tone pair and light position for a placeholder, so neighbours differ. */
export const toneStyle = (seed: number): CSSProperties => {
  const tone = (seed % TONES) + 1;
  return {
    "--light": `var(--tone-${tone}a)`,
    "--shade": `var(--tone-${tone}b)`,
    "--x": `${(seed * 37 + 22) % 100}%`,
    "--y": `${(seed * 23 + 12) % 70}%`,
  } as CSSProperties;
};
