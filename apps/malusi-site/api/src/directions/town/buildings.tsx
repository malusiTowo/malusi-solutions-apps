import type { CategoryIcon } from "@malusi-site/core/content";
import type { CSSProperties, ReactNode } from "react";
import { seeded } from "~/lib/seeded";
import { BLOCK, boxSides, onSide, outline, project, type Spot } from "./iso";
import s from "./town.module.css";

/** `paint` 1–5 picks a wall colour; the lamp and glass paints have fixed ones. */
export function Box({
  at,
  size,
  paint,
}: {
  at: Spot;
  size: Spot;
  paint: 1 | 2 | 3 | 4 | 5 | "grass" | "road" | "dark" | "glass";
}) {
  const { top, left, right } = boxSides(at, size);
  return (
    <g className={s.box} data-paint={paint}>
      <path className={s.boxLeft} d={left} />
      <path className={s.boxRight} d={right} />
      <path className={s.boxTop} d={top} />
    </g>
  );
}

function Side({
  side,
  corner,
  children,
}: {
  side: "left" | "right";
  corner: Spot;
  children: ReactNode;
}) {
  return <g transform={onSide(side, corner)}>{children}</g>;
}

/** Rows of windows on both visible walls of a box; some are lit and some flicker. */
function Windows({
  at: [x, y, z],
  size: [width, depth, height],
  seed,
}: {
  at: Spot;
  size: Spot;
  seed: number;
}) {
  const random = seeded(seed);
  const wall = (length: number) => {
    const columns = Math.max(1, Math.floor(length / 0.62));
    const gap = length / columns;
    return Array.from({ length: columns * Math.floor((height - 0.3) / 0.75) }, (_, index) => {
      const lit = random();
      return (
        <rect
          key={index}
          className={lit > 0.55 ? s.lit : s.glass}
          data-flickers={lit > 0.9 || undefined}
          style={{ "--at": index } as CSSProperties}
          x={(index % columns) * gap + gap * 0.22}
          y={-height + 0.28 + Math.floor(index / columns) * 0.75}
          width={gap * 0.56}
          height="0.42"
        />
      );
    });
  };
  return (
    <>
      <Side side="left" corner={[x, y + depth, z]}>
        {wall(width)}
      </Side>
      <Side side="right" corner={[x + width, y + depth, z]}>
        {wall(depth)}
      </Side>
    </>
  );
}

export function Tree({ at: [x, y, z], size = 1 }: { at: Spot; size?: number }) {
  const foot = project([x, y, z]);
  const head = project([x, y, z + size * 1.15]);
  return (
    <g>
      <path className={s.trunk} d={`M${foot.x - 3} ${foot.y}V${head.y}H${foot.x + 3}V${foot.y}Z`} />
      <circle className={s.leafDark} cx={head.x} cy={head.y} r={size * 24} />
      <circle className={s.leaf} cx={head.x - size * 5} cy={head.y - size * 6} r={size * 17} />
    </g>
  );
}

const towers = [
  { at: [0.5, 0.5, 0], size: [2.1, 2.1, 6.4], paint: 1 },
  { at: [3.3, 0.6, 0], size: [2, 2.2, 4.2], paint: 2 },
  { at: [0.6, 3.4, 0], size: [2.2, 2, 3], paint: 4 },
] as const;

const Offices = () => (
  <>
    {towers.map(({ at, size, paint }, index) => (
      <g key={paint}>
        <Box at={at} size={size} paint={paint} />
        <Windows at={at} size={size} seed={index + 3} />
      </g>
    ))}
    <Box at={[1, 1, 6.4]} size={[0.8, 0.8, 0.5]} paint={3} />
    <Box at={[3.9, 1.2, 4.2]} size={[0.9, 0.9, 0.7]} paint={5} />
    <Tree at={[4.2, 4.3, 0]} />
    <Tree at={[5.1, 3.8, 0]} size={0.75} />
  </>
);

const Cinema = () => (
  <>
    <Tree at={[0.6, 0.8, 0]} />
    <Box at={[0.9, 0.7, 0]} size={[4.2, 3.4, 2.9]} paint={4} />
    <Side side="left" corner={[0.9, 4.1, 0]}>
      <rect className={s.shadeWall} x="0.5" y="-1.2" width="3.2" height="1.2" />
      {[0.7, 1.5, 2.3, 3.1].map((x) => (
        <rect key={x} className={s.lit} x={x} y="-1" width="0.5" height="1" />
      ))}
    </Side>
    <Side side="right" corner={[5.1, 4.1, 0]}>
      {[0.4, 1.4, 2.4].map((x) => (
        <rect key={x} className={s.glass} x={x} y="-2.3" width="0.6" height="1.1" />
      ))}
    </Side>
    <Box at={[0.7, 4.1, 1.3]} size={[4.6, 0.8, 0.55]} paint={2} />
    <Side side="left" corner={[0.7, 4.9, 1.3]}>
      {Array.from({ length: 11 }, (_, index) => (
        <circle
          key={index}
          className={s.bulb}
          style={{ "--at": index } as CSSProperties}
          cx={0.3 + index * 0.4}
          cy="-0.27"
          r="0.11"
        />
      ))}
    </Side>
    {/* A reel on the roof, turning. */}
    <Box at={[1.4, 2.6, 2.9]} size={[3.2, 0.5, 0.3]} paint={3} />
    <Side side="left" corner={[3, 3, 5]}>
      <g className={s.spin}>
        <circle className={s.reel} r="1.6" />
        {[0, 72, 144, 216, 288].map((turn) => (
          <circle key={turn} className={s.lit} cy="-0.95" r="0.4" transform={`rotate(${turn})`} />
        ))}
        <circle className={s.lit} r="0.2" />
      </g>
    </Side>
  </>
);

const CameraHouse = () => (
  <>
    <Tree at={[0.7, 0.6, 0]} size={0.85} />
    <Box at={[0.6, 1.3, 0]} size={[4.9, 2.6, 3.3]} paint={3} />
    <Box at={[0.6, 1.3, 3.3]} size={[4.9, 2.6, 0.55]} paint={5} />
    <Box at={[2, 1.7, 3.85]} size={[2, 1.6, 0.9]} paint={5} />
    <Box at={[0.9, 1.9, 3.85]} size={[0.7, 0.7, 0.35]} paint={4} />
    <Side side="left" corner={[0.6, 3.9, 0]}>
      <circle className={s.lensRim} cx="2.55" cy="-1.7" r="1.42" />
      <circle className={s.lensGlass} cx="2.55" cy="-1.7" r="1.08" />
      <circle className={s.lensDeep} cx="2.55" cy="-1.7" r="0.62" />
      <circle className={s.lit} cx="2.2" cy="-2.1" r="0.22" />
      <rect className={s.lit} x="0.25" y="-3" width="0.75" height="0.5" />
      <rect className={s.shadeWall} x="4.2" y="-0.9" width="0.5" height="0.9" />
    </Side>
    <Side side="right" corner={[5.5, 3.9, 0]}>
      <rect className={s.glass} x="0.6" y="-2.5" width="1.3" height="0.9" />
    </Side>
    <Tree at={[5.2, 5.1, 0]} size={0.7} />
    <Tree at={[0.8, 5.2, 0]} size={0.7} />
  </>
);

function Speaker({ at, height, paint }: { at: Spot; height: number; paint: 1 | 5 }) {
  const [x, y, z] = at;
  return (
    <>
      <Box at={at} size={[1.6, 1.6, height]} paint={paint} />
      <Side side="left" corner={[x, y + 1.6, z]}>
        {[0.85, 2.15, 3.45]
          .filter((up) => up + 0.6 < height)
          .map((up, index) => (
            <g key={up} transform={`translate(0.8 ${-up})`}>
              <g className={s.thump} style={{ "--at": index } as CSSProperties}>
                <circle className={s.lensRim} r="0.58" />
                <circle className={s.lit} r="0.24" />
              </g>
            </g>
          ))}
      </Side>
    </>
  );
}

const Bandstand = () => (
  <>
    <Tree at={[5.2, 0.7, 0]} />
    <Box at={[0.5, 0.6, 0]} size={[5, 3.6, 0.7]} paint={2} />
    <Speaker at={[0.7, 0.9, 0.7]} height={4.3} paint={5} />
    <Box at={[2.4, 0.8, 0.7]} size={[1.4, 0.3, 3]} paint={4} />
    <Speaker at={[3.7, 0.9, 0.7]} height={3} paint={1} />
    <Box at={[2.5, 2.7, 0.7]} size={[1.1, 0.7, 0.8]} paint={3} />
    <Side side="left" corner={[0.5, 4.2, 0]}>
      {Array.from({ length: 9 }, (_, index) => (
        <circle
          key={index}
          className={s.bulb}
          style={{ "--at": index } as CSSProperties}
          cx={0.5 + index * 0.5}
          cy="-0.35"
          r="0.12"
        />
      ))}
    </Side>
    <Tree at={[1, 5.3, 0]} size={0.65} />
    <Tree at={[4.7, 5.2, 0]} size={0.75} />
  </>
);

const Fairground = () => (
  <>
    <Tree at={[0.7, 0.8, 0]} size={0.8} />
    <path
      className={s.legs}
      d={`${outline([1.7, 2.4, 0], [3, 2.4, 2.8], [4.3, 2.4, 0])}`}
      fill="none"
    />
    <Side side="left" corner={[3, 2.6, 2.8]}>
      <g className={s.wheel}>
        <circle className={s.rim} r="2.1" />
        {Array.from({ length: 8 }, (_, index) => (
          <g key={index} transform={`rotate(${index * 45})`}>
            <path className={s.spoke} d="M0 0V-2.1" />
            <circle className={s.cabin} data-cabin={(index % 4) + 1} cy="-2.1" r="0.4" />
          </g>
        ))}
        <circle className={s.lit} r="0.4" />
      </g>
    </Side>
    <Box at={[0.8, 4.2, 0]} size={[1.5, 1.2, 1]} paint={1} />
    <Box at={[0.7, 4.1, 1]} size={[1.7, 1.4, 0.3]} paint={4} />
    <Tree at={[4.9, 4.8, 0]} />
  </>
);

/** For a category without an icon: a house. */
const House = () => (
  <>
    <Tree at={[0.8, 0.8, 0]} />
    <Box at={[1, 1.2, 0]} size={[3.8, 3, 2.4]} paint={3} />
    <Windows at={[1, 1.2, 0]} size={[3.8, 3, 2.4]} seed={8} />
    <path
      className={s.roofLight}
      d={outline([1, 4.2, 2.4], [4.8, 4.2, 2.4], [4.8, 2.7, 4.3], [1, 2.7, 4.3])}
    />
    <path className={s.roofDark} d={outline([4.8, 4.2, 2.4], [4.8, 1.2, 2.4], [4.8, 2.7, 4.3])} />
    <Tree at={[5.2, 5, 0]} size={0.8} />
  </>
);

const Park = () => (
  <>
    <path
      className={s.pond}
      d={(() => {
        const { x, y } = project([3.2, 2.8, 0]);
        return `M${x - 74} ${y}a74 40 0 1 0 148 0a74 40 0 1 0-148 0Z`;
      })()}
    />
    {(
      [
        [0.7, 0.9, 1.1],
        [2.4, 0.6, 0.8],
        [5.1, 0.9, 1],
        [0.8, 3.1, 0.75],
        [5.3, 3.4, 0.85],
        [1.1, 5.2, 1],
        [3.2, 5.3, 0.7],
        [5, 5.2, 0.9],
      ] as const
    ).map(([x, y, size]) => (
      <Tree key={`${x}-${y}`} at={[x, y, 0]} size={size} />
    ))}
  </>
);

const buildings: Record<CategoryIcon, () => ReactNode> = {
  companies: Offices,
  films: Cinema,
  photography: CameraHouse,
  music: Bandstand,
  hobbies: Fairground,
};

/** One city block, drawn with its back corner at (0, 0). */
export function Block({ icon, park = false }: { icon?: CategoryIcon | undefined; park?: boolean }) {
  const Building = park ? Park : icon ? buildings[icon] : House;
  return (
    <>
      <Box at={[0, 0, 0]} size={[BLOCK, BLOCK, 0.22]} paint="grass" />
      <g transform="translate(0 -8.8)">
        <Building />
      </g>
    </>
  );
}
