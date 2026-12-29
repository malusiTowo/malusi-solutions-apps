import type { CategoryIcon } from "@malusi-site/core/content";
import { round, seeded } from "~/lib/seeded";
import s from "./zine.module.css";

const LEVELS = 9;

/** The screens every halftone on the page is made of, from sparse dots to nearly solid. */
export function Screens() {
  return (
    <svg className={s.screens} aria-hidden>
      <defs>
        {(["pink", "blue"] as const).flatMap((ink) =>
          Array.from({ length: LEVELS }, (_, level) => (
            <pattern
              key={`${ink}-${level}`}
              id={`${ink}-${level}`}
              width="12"
              height="12"
              patternUnits="userSpaceOnUse"
              patternTransform={`rotate(${ink === "pink" ? 45 : 18})`}
            >
              <circle className={s[ink]} cx="6" cy="6" r={round(1.2 + level * 0.8)} />
            </pattern>
          )),
        )}
      </defs>
    </svg>
  );
}

type Ink = "pink" | "blue";

/** A ball shaded with dots: rings of ever denser screen on one shared grid. */
export function Ball({ ink, className = "" }: { ink: Ink; className?: string | undefined }) {
  return (
    <svg viewBox="0 0 600 600" className={`${s.ink} ${className}`} aria-hidden>
      {Array.from({ length: LEVELS }, (_, level) => {
        const share = level / LEVELS;
        return (
          <circle
            key={level}
            cx={300 + share * 90}
            cy={300 + share * 80}
            r={round(298 * (1 - share) ** 0.8)}
            fill={`url(#${ink}-${level})`}
          />
        );
      })}
    </svg>
  );
}

/** A picture-shaped block of dots, denser toward the bottom, with a solid in the other ink. */
export function Fill({ index }: { index: number }) {
  const [ink, other]: [Ink, Ink] = index % 2 ? ["blue", "pink"] : ["pink", "blue"];
  const random = seeded(index + 4);
  const at = { x: 120 + random() * 260, y: 130 + random() * 160, r: 70 + random() * 60 };
  return (
    <svg viewBox="0 0 500 500" preserveAspectRatio="xMidYMid slice" className={s.fill} aria-hidden>
      <g className={s.ink}>
        {Array.from({ length: LEVELS }, (_, level) => (
          <rect
            key={level}
            y={round((level / LEVELS) * 500)}
            width="500"
            height={500 / LEVELS + 1}
            fill={`url(#${ink}-${level})`}
          />
        ))}
      </g>
      <g className={`${s.ink} ${s.plate}`}>
        {index % 3 === 0 && (
          <circle className={s[other]} cx={round(at.x)} cy={round(at.y)} r={round(at.r)} />
        )}
        {index % 3 === 1 && <path className={s[other]} d={`M${round(at.x)} 60L460 430H60Z`} />}
        {index % 3 === 2 && (
          <path className={s[other]} d="M0 330Q60 250 125 330T250 330T375 330T500 330V500H0Z" />
        )}
      </g>
    </svg>
  );
}

/** A clip path like paper pulled apart by hand. The same seed always tears the same way. */
export const torn = (seed: number): string => {
  const random = seeded(seed * 31 + 7);
  const steps = 22;
  const bite = () => round(random() * 2.6);
  const side = (point: (along: number, depth: number) => string) =>
    Array.from({ length: steps }, (_, step) => point(round((step / steps) * 100), bite()));
  return `polygon(${[
    ...side((along, depth) => `${along}% ${depth}%`),
    ...side((along, depth) => `${100 - depth * 0.7}% ${along}%`),
    ...side((along, depth) => `${100 - along}% ${100 - depth}%`),
    ...side((along, depth) => `${depth * 0.7}% ${100 - along}%`),
  ].join(",")})`;
};

/** Doodles in two passes: `flat` is the pink plate, `line` the blue pen over it. */
const doodles: Record<CategoryIcon, { flat: string; line: string }> = {
  companies: {
    flat: "M22 92H182V182H22ZM12 46H190L200 92H4Z",
    line: "M24 92V180H180V92M8 90L22 44H184L198 90Q198 108 180 108T160 90Q158 108 140 108T120 90Q118 108 101 108T82 90Q80 108 62 108T43 90Q42 108 25 108T8 90ZM60 46L46 90M101 46V90M143 46L158 90M46 180V130H88V180M108 130H160V160H108Z",
  },
  films: {
    flat: "M16 78H186V178H16ZM12 40L178 8L186 42L18 74Z",
    line: "M18 80H184V176H18ZM18 72L12 42L176 10L184 42ZM46 36L60 64M88 28L102 56M130 20L144 48M86 104V152L128 128Z",
  },
  photography: {
    flat: "M14 62H188V172H14ZM66 36H132L142 62H56Z",
    line: "M16 64H54L68 38H132L146 64H186V170H16ZM101 76A40 40 0 1 1 100 76ZM101 96A20 20 0 1 1 100 96ZM34 82H50M160 84A4 4 0 1 1 159 84M28 64V54H44V64",
  },
  music: {
    flat: "M10 48H192V168H10Z",
    line: "M12 50H190V166H12ZM28 66H174V128H28ZM66 82A16 16 0 1 1 65 82ZM136 82A16 16 0 1 1 135 82ZM84 90H118V106H84M52 166L62 144H140L150 166M66 92V104M136 92V104",
  },
  hobbies: {
    flat: "M100 14L126 72L188 78L142 120L156 182L100 150L44 182L58 120L12 78L74 72Z",
    line: "M100 12L125 72L190 78L141 120L157 184L100 151L43 184L59 120L10 78L75 72ZM100 48L111 84L148 87L118 109",
  },
};

export function Doodle({ icon }: { icon: CategoryIcon | undefined }) {
  // Without an icon: a scribbled arrow.
  const { flat, line } = icon
    ? doodles[icon]
    : {
        flat: "M20 80H120V40L190 100L120 160V120H20Z",
        line: "M20 80H120V40L190 100L120 160V120H20Z",
      };
  return (
    <svg viewBox="-6 -4 214 200" className={s.doodle} aria-hidden>
      <path className={`${s.pink} ${s.ink} ${s.plate}`} d={flat} transform="translate(8 7)" />
      <path className={s.pen} d={line} />
    </svg>
  );
}

/** A pen stroke that wobbles across whatever it underlines. */
export function Scribble({ seed }: { seed: number }) {
  const random = seeded(seed + 90);
  const points = Array.from({ length: 9 }, (_, step) => `${step * 50} ${round(4 + random() * 9)}`);
  return (
    <svg viewBox="0 0 400 16" preserveAspectRatio="none" className={s.scribble} aria-hidden>
      <path
        d={`M${points[0]}${points
          .slice(1)
          .map((point) => `L${point}`)
          .join("")}`}
      />
    </svg>
  );
}
