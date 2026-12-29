import { round, seeded } from "../../lib/seeded";

export const SCENE = { width: 1600, height: 1000 } as const;
export const HOURS = 6;

export interface Ridge {
  /** Height of the ground at `x`, in scene units from the top. */
  readonly at: (x: number) => number;
  readonly path: string;
}

/**
 * A ridge line across the scene. `sharp` folds the waves into peaks for far mountains;
 * without it the same waves make rolling hills.
 */
export const ridge = (
  seed: number,
  { base, rise, sharp = false }: { base: number; rise: number; sharp?: boolean },
): Ridge => {
  const random = seeded(seed);
  const waves = [1, 2.3, 5.1].map((frequency, index) => ({
    frequency: (frequency * (0.8 + random() * 0.4) * Math.PI) / SCENE.width,
    phase: random() * Math.PI * 2,
    size: 1 / (index + 1) ** 1.35,
  }));
  const total = waves.reduce((sum, { size }) => sum + size, 0);
  const at = (x: number) => {
    const height = waves.reduce((sum, { frequency, phase, size }) => {
      const wave = Math.sin(x * frequency * (sharp ? 1.6 : 1) + phase);
      return sum + size * (sharp ? 1 - Math.abs(wave) : (wave + 1) / 2);
    }, 0);
    return round(base - (height / total) * rise);
  };
  const line = Array.from({ length: SCENE.width / 20 + 1 }, (_, step) => {
    const x = step * 20;
    return `L${x} ${at(x)}`;
  }).join("");
  return { at, path: `M0 ${SCENE.height}${line}L${SCENE.width} ${SCENE.height}Z` };
};

/** A pine standing on (x, y): three overlapping tiers on a trunk. */
export const pine = (x: number, y: number, height: number): string => {
  const tier = (bottom: number, top: number, half: number) =>
    `M${round(x - half * height)} ${round(y - bottom * height)}L${x} ${round(y - top * height)}L${round(x + half * height)} ${round(y - bottom * height)}Z`;
  const trunk = `M${round(x - height * 0.025)} ${y}V${round(y - height * 0.2)}H${round(x + height * 0.025)}V${y}Z`;
  return trunk + tier(0.1, 0.6, 0.21) + tier(0.33, 0.8, 0.165) + tier(0.56, 1, 0.12);
};

/** A clump of pines along a ridge, drawn as one path. */
export const forest = (seed: number, ground: Ridge, count: number, height: number): string => {
  const random = seeded(seed);
  return Array.from({ length: count }, () => {
    // Squaring pulls the trees into a crowd at one side instead of an even row.
    const x = Math.round(SCENE.width * random() ** 1.6);
    return pine(x, ground.at(x) + 8, height * (0.5 + random() * 0.7));
  }).join("");
};

/** The hour a category is set in: the first at morning, the last at night. */
export const hourOf = (index: number, count: number): number =>
  count > 1 ? 2 + Math.round((index * (HOURS - 2)) / (count - 1)) : 3;

/** The hour after `hour`; night is followed by dawn. */
export const nextHour = (hour: number): number => (hour % HOURS) + 1;
