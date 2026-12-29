export interface Drop {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface Pool {
  /** The mass in the middle, with the droplets that slip in and out of it. */
  readonly core: ReadonlyArray<Drop>;
  /** One per category, in order. */
  readonly moons: ReadonlyArray<Drop>;
}

/** Space kept under every moon for its name. */
const LABEL = 46;
const TURN = Math.PI * 2;

/**
 * Where everything floats in a `width` × `height` box after `seconds`. Moons keep an even
 * spacing around an ellipse that leaves room for their names on every side.
 */
export const float = (
  { width, height }: { width: number; height: number },
  count: number,
  seconds: number,
  held?: number,
): Pool => {
  const unit = Math.min(width, height * 1.25);
  const cx = width / 2;
  const cy = (height - LABEL) / 2;
  const moon = Math.min(unit * 0.082, (width / Math.max(count, 1)) * 0.34);
  // The longest names are wider than their moons, so a phone needs a narrower orbit.
  const rx = Math.min(width * 0.5 - 68, width * 0.4, unit * 0.95) - moon * 0.2;
  const ry = height / 2 - moon - LABEL / 2 - 4;
  const heart = Math.min(unit * 0.19, ry * 0.62);
  const swell = Math.sin(seconds * 0.7) * 0.05;
  return {
    core: [
      { x: cx - heart * 0.42, y: cy + Math.sin(seconds * 0.5) * heart * 0.2, r: heart },
      {
        x: cx + heart * 0.72 + Math.cos(seconds * 0.43) * heart * 0.22,
        y: cy - heart * 0.3 + Math.sin(seconds * 0.61) * heart * 0.24,
        r: heart * (0.72 + swell),
      },
      {
        x: cx + Math.cos(seconds * 0.31 + 2) * heart * 1.75,
        y: cy + Math.sin(seconds * 0.31 + 2) * heart * 1.05,
        r: heart * 0.26,
      },
      {
        x: cx + Math.cos(-seconds * 0.23) * heart * 1.9,
        y: cy + Math.sin(-seconds * 0.23) * heart * 1.2,
        r: heart * 0.16,
      },
    ],
    moons: Array.from({ length: count }, (_, index) => {
      const angle = (index / count) * TURN + seconds * 0.05 - Math.PI * 0.72;
      return {
        x: cx + Math.cos(angle) * rx,
        y: cy + Math.sin(angle) * ry,
        r: moon * (index === held ? 1.28 : 1 + Math.sin(seconds * 0.9 + index * 2) * 0.05),
      };
    }),
  };
};
