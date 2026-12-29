import type { CSSProperties, ReactNode } from "react";
import { cycle } from "~/lib/seeded";
import s from "./sleeve.module.css";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** Rainbow arches, stacked and turned. */
const Arches = () => (
  <>
    {[0, 1, 2, 3].map((quarter) => (
      <g key={quarter} transform={`rotate(${quarter * 90} 150 150)`}>
        {[150, 118, 86, 54, 22].map((radius, ring) => (
          <circle key={radius} className={ring % 2 ? s.a : quarter % 2 ? s.c : s.b} r={radius} />
        ))}
      </g>
    ))}
  </>
);

/** Half discs falling through a column. */
const Halves = () => (
  <>
    {range(9).map((index) => {
      const x = 50 + (index % 3) * 100;
      const y = 50 + Math.floor(index / 3) * 100;
      return (
        <path
          key={index}
          className={index % 2 ? s.b : s.c}
          d="M-50 0A50 50 0 0 1 50 0Z"
          transform={`translate(${x} ${y}) rotate(${((index * 5) % 4) * 90})`}
        />
      );
    })}
  </>
);

/** An aperture. */
const Aperture = () => (
  <>
    <circle className={s.b} cx="150" cy="150" r="132" />
    {range(6).map((blade) => (
      <path
        key={blade}
        className={blade % 2 ? s.a : s.c}
        d="M150 18A132 132 0 0 1 264 84L186 128Z"
        transform={`rotate(${blade * 60} 150 150)`}
      />
    ))}
    <circle className={s.a} cx="150" cy="150" r="30" />
  </>
);

const levels = [90, 170, 130, 230, 190, 260, 150, 210, 110, 60];

/** Levels rising and falling. */
const Levels = () => (
  <>
    {levels.map((height, index) => (
      <rect
        key={index}
        className={index % 3 === 1 ? s.c : s.b}
        x={index * 30 + 4}
        y={150 - height / 2}
        width="22"
        height={height}
        rx="11"
      />
    ))}
  </>
);

/** A fat flower. */
const Flower = () => (
  <>
    {range(8).map((petal) => (
      <ellipse
        key={petal}
        className={petal % 2 ? s.b : s.c}
        cx="150"
        cy="74"
        rx="40"
        ry="66"
        transform={`rotate(${petal * 45} 150 150)`}
      />
    ))}
    <circle className={s.a} cx="150" cy="150" r="42" />
    <circle className={s.b} cx="150" cy="150" r="20" />
  </>
);

const covers = [Arches, Halves, Aperture, Levels, Flower] as const;

/** Sleeve colours by position, for anything drawn in a category's scheme. */
export const sleeveColours = (index: number) => {
  const scheme = (index % covers.length) + 1;
  return {
    "--a": `var(--sleeve-${scheme}a)`,
    "--b": `var(--sleeve-${scheme}b)`,
    "--c": `var(--sleeve-${scheme}c)`,
  } as CSSProperties;
};

/** Cover art. Position picks the design, so any number of categories gets a sleeve. */
export function Cover({ index }: { index: number }) {
  const Art = cycle(covers, index);
  return (
    <svg viewBox="0 0 300 300" className={s.cover} aria-hidden>
      <Art />
    </svg>
  );
}

export function Disc({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <span className={`${s.disc} ${className}`}>
      <span className={s.label}>{children}</span>
    </span>
  );
}
