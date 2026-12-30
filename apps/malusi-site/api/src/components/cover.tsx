import type { CategoryIcon } from "@malusi-site/core/content";
import type { ReactNode } from "react";
import { type Sleeve, sleeves } from "~/theme/crate";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);
const levels = [90, 170, 130, 230, 190, 260, 150, 210, 110, 60];

/** Each draws on a 300 × 300 sleeve. */
const art: Readonly<Record<CategoryIcon, (sleeve: Sleeve) => ReactNode>> = {
  /** Rainbow arches, stacked and turned. */
  arches: ({ ground, figure, accent }) =>
    range(4).map((quarter) => (
      <g key={quarter} transform={`rotate(${quarter * 90} 150 150)`}>
        {[150, 118, 86, 54, 22].map((radius, ring) => (
          <circle
            key={radius}
            fill={ring % 2 ? ground : quarter % 2 ? accent : figure}
            r={radius}
          />
        ))}
      </g>
    )),

  /** Half discs falling through a column. */
  halves: ({ figure, accent }) =>
    range(9).map((index) => (
      <path
        key={index}
        fill={index % 2 ? figure : accent}
        d="M-50 0A50 50 0 0 1 50 0Z"
        transform={`translate(${50 + (index % 3) * 100} ${50 + Math.floor(index / 3) * 100}) rotate(${((index * 5) % 4) * 90})`}
      />
    )),

  /** A camera's aperture. */
  aperture: ({ ground, figure, accent }) => [
    <circle key="ring" fill={figure} cx="150" cy="150" r="132" />,
    ...range(6).map((blade) => (
      <path
        key={blade}
        fill={blade % 2 ? ground : accent}
        d="M150 18A132 132 0 0 1 264 84L186 128Z"
        transform={`rotate(${blade * 60} 150 150)`}
      />
    )),
    <circle key="opening" fill={ground} cx="150" cy="150" r="30" />,
  ],

  /** Sound levels rising and falling. */
  levels: ({ figure, accent }) =>
    levels.map((height, index) => (
      <rect
        key={index}
        fill={index % 3 === 1 ? accent : figure}
        x={index * 30 + 4}
        y={150 - height / 2}
        width="22"
        height={height}
        rx="11"
      />
    )),

  /** A fat flower. */
  flower: ({ ground, figure, accent }) => [
    ...range(8).map((petal) => (
      <ellipse
        key={petal}
        fill={petal % 2 ? figure : accent}
        cx="150"
        cy="74"
        rx="40"
        ry="66"
        transform={`rotate(${petal * 45} 150 150)`}
      />
    )),
    <circle key="middle" fill={ground} cx="150" cy="150" r="42" />,
    <circle key="eye" fill={figure} cx="150" cy="150" r="20" />,
  ],
};

/**
 * A sleeve's cover. The colours are written into the drawing rather than read from custom
 * properties, so that share images can use it too.
 */
export function Cover({ icon, className }: { icon: CategoryIcon; className?: string | undefined }) {
  const sleeve = sleeves[icon];
  return (
    <svg
      viewBox="0 0 300 300"
      width="300"
      height="300"
      className={className}
      style={{ background: sleeve.ground }}
      aria-hidden
    >
      {art[icon](sleeve)}
    </svg>
  );
}
