import type { ServiceSlug } from "@mso-site/core/content";

const WIDTH = 1200;
const HEIGHT = 300;
const COUNT = 15;
const lanes = Array.from({ length: COUNT }, (_, index) => index);

/** Fixed shuffles, so the drawing is the same on the server and in the browser. */
const TANGLE = [9, 2, 13, 6, 0, 11, 4, 14, 7, 1, 12, 5, 10, 3, 8];
const DETOUR = [4, 12, 1, 9, 14, 3, 10, 0, 6, 13, 2, 11, 7, 5, 8];

const spread = (lane: number) => 14 + (lane / (COUNT - 1)) * (HEIGHT - 28);
const bundle = (lane: number) => HEIGHT / 2 + (lane - (COUNT - 1) / 2) * 5;
const at = (order: readonly number[], lane: number) => order[lane] ?? lane;

/** Each kind of work, drawn as what happens to the lines passing through it. */
const shapes: Record<ServiceSlug, (lane: number) => readonly [number, number, number]> = {
  // Tangled going in, in order coming out.
  "ai-automation": (lane) => [spread(at(TANGLE, lane)), spread(at(DETOUR, lane)), spread(lane)],
  // One source reaching many hands.
  "mobile-apps": (lane) => [bundle(lane), bundle(lane), spread(lane)],
  // Many people using the same way in.
  "web-apps": (lane) => [spread(lane), bundle(lane), bundle(lane)],
  // Lanes re-routed to fit.
  "bespoke-systems": (lane) => [spread(lane), spread((lane + 7) % COUNT), spread(COUNT - 1 - lane)],
};

export function FlowLines({
  kind,
  className,
  animate = false,
}: {
  kind: ServiceSlug;
  className: string | undefined;
  animate?: boolean;
}) {
  const shape = shapes[kind];
  return (
    <svg
      className={className}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
      data-animate={animate}
    >
      {lanes.map((lane) => {
        const [start, middle, end] = shape(lane);
        const path = `M0 ${start}C190 ${start} 210 ${middle} 400 ${middle}S640 ${end} 800 ${end}H${WIDTH}`;
        return (
          <path
            key={lane}
            d={path}
            fill="none"
            vectorEffect="non-scaling-stroke"
            data-strong={lane % 5 === 2}
          />
        );
      })}
    </svg>
  );
}
