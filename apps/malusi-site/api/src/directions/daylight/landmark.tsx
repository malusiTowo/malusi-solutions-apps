import type { CategoryIcon } from "@malusi-site/core/content";
import type { ReactNode } from "react";
import { seeded } from "~/lib/seeded";
import { pine } from "./land";
import s from "./daylight.module.css";

/** Drawn standing on (0, 0) in the hill's own colour, so each reads as a silhouette. */
const towers = [
  [-190, 74, 150],
  [-124, 92, 268],
  [-40, 66, 196],
  [18, 104, 330],
  [114, 70, 226],
  [176, 60, 130],
] as const;

function City() {
  const random = seeded(12);
  return (
    <>
      {towers.map(([x, width, height]) => (
        <g key={x}>
          <rect x={x} y={-height} width={width} height={height + 60} />
          {Array.from({ length: Math.floor(height / 30) * 3 }, (_, index) => {
            if (random() > 0.42) return null;
            const column = index % 3;
            return (
              <rect
                key={index}
                className={s.lit}
                x={x + 12 + column * ((width - 24) / 3)}
                y={-height + 16 + Math.floor(index / 3) * 30}
                width={(width - 24) / 3 - 7}
                height="14"
              />
            );
          })}
        </g>
      ))}
      <path d="M66-330V-400H74V-330ZM-82-268V-306H-76V-268Z" />
    </>
  );
}

const DriveIn = () => (
  <>
    <path d="M-150-90V40H-138V-90ZM138-90V40H150V-90ZM-206-312H206V-74H-206Z" />
    <rect className={s.lit} x="-190" y="-296" width="380" height="206" />
    <path className={s.beam} d="M-470-6L-190-296V-90Z" />
    <path d="M-500 20V-26H-456V20Z" />
    {[-330, -90, 40, 262].map((x) => (
      <path
        key={x}
        transform={`translate(${x} 34)`}
        d="M-46 0V-20Q-44-28-30-29L-18-46Q-14-50-6-50H14Q21-50 25-45L36-28Q48-27 49-18V0Z"
      />
    ))}
  </>
);

const Tripod = () => (
  <>
    <path d="M-12-190L-108 30H-94L6-180ZM12-190L108 30H94L-6-180ZM-7-190H7V40H-7Z" />
    <path d="M-22-206H22V-184H-22Z" />
    <path d="M-88-322Q-88-332-78-332H-44L-30-354H26L40-332H78Q88-332 88-322V-216Q88-206 78-206H-78Q-88-206-88-216Z" />
    <circle className={s.lit} cy="-270" r="44" />
    <circle cy="-270" r="31" />
    <circle className={s.lit} cx="-10" cy="-281" r="8" />
  </>
);

const bird = "M-17 0Q-15-19 3-20Q5-29 14-29Q22-29 23-22L31-19L23-16Q21 0 3 1L-30 13Z";

/** Birds on five wires, sitting where notes would. */
const Wires = () => (
  <>
    {[-560, 0, 560].map((x) => (
      <path
        key={x}
        d={`M${x - 6}-360H${x + 6}V80H${x - 6}ZM${x - 52}-340H${x + 52}V-331H${x - 52}Z`}
      />
    ))}
    <g className={s.wires}>
      {[0, 1, 2, 3, 4].map((wire) => (
        <path
          key={wire}
          d={`M-1120 ${-330 + wire * 30}Q-840 ${-270 + wire * 30}-560 ${-330 + wire * 30}T0 ${-330 + wire * 30}T560 ${-330 + wire * 30}`}
          transform={wire % 2 ? "translate(0 2)" : undefined}
        />
      ))}
    </g>
    {(
      [
        [-420, -290],
        [-330, -242],
        [-250, -210],
        [-150, -260],
        [-70, -302],
        [110, -346],
        [190, -350],
      ] as const
    ).map(([x, y]) => (
      <path key={x} d={bird} transform={`translate(${x} ${y}) scale(1.25)`} />
    ))}
  </>
);

const Camp = () => (
  <>
    <path d={pine(-250, 24, 300) + pine(-176, 20, 210) + pine(236, 30, 340) + pine(310, 30, 240)} />
    <path d="M-10-160L-150 24H130Z" />
    <path className={s.lit} d="M-10-128L-70 20H50Z" />
    <path d="M-10-128L-14 22H-6Z" />
    <path
      className={s.fire}
      d="M172 20Q150-6 170-30Q172-14 182-18Q180-44 198-58Q196-32 210-18Q220-2 204 20Z"
    />
  </>
);

const Grove = () => (
  <path
    d={[-210, -130, -40, 50, 150, 220]
      .map((x, index) => pine(x, 20, 170 + ((index * 67) % 130)))
      .join("")}
  />
);

const landmarks: Record<CategoryIcon, () => ReactNode> = {
  companies: City,
  films: DriveIn,
  photography: Tripod,
  music: Wires,
  hobbies: Camp,
};

export function Landmark({ icon }: { icon: CategoryIcon | undefined }) {
  const Shape = icon ? landmarks[icon] : Grove;
  return <Shape />;
}
