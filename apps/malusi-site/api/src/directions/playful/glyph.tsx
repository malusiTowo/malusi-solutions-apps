import type { CategoryIcon } from "@malusi-site/core/content";
import type { ReactNode } from "react";
import s from "./glyph.module.css";

const PERFORATIONS = Array.from({ length: 9 }, (_, index) => index * 16);
const BLADES = Array.from({ length: 6 }, (_, index) => index * 60);

const shapes: Record<CategoryIcon, ReactNode> = {
  companies: (
    <g>
      <rect className={s.rise} x="8" y="46" width="24" height="46" rx="5" />
      <rect
        className={`${s.rise} ${s.late} ${s.light}`}
        x="38"
        y="26"
        width="24"
        height="66"
        rx="5"
      />
      <rect className={`${s.rise} ${s.later}`} x="68" y="8" width="24" height="84" rx="5" />
    </g>
  ),
  films: (
    <g>
      <rect x="4" y="16" width="92" height="68" rx="8" />
      {/* Nested svg clips the perforations to the strip while they slide. */}
      <svg x="4" y="16" width="92" height="68" viewBox="4 16 92 68">
        <g className={s.march}>
          {PERFORATIONS.map((x) => (
            <g key={x} className={s.light}>
              <rect x={x - 8} y="22" width="8" height="8" rx="2" />
              <rect x={x - 8} y="70" width="8" height="8" rx="2" />
            </g>
          ))}
        </g>
      </svg>
      <path className={s.light} d="M42 38v24l22-12z" />
    </g>
  ),
  photography: (
    <g>
      <circle cx="50" cy="50" r="46" />
      <g className={s.iris}>
        {BLADES.map((angle) => (
          <path
            key={angle}
            className={s.light}
            transform={`rotate(${angle} 50 50)`}
            d="M50 10a40 40 0 0 1 33 17L58 38a16 16 0 0 0-13-4z"
          />
        ))}
      </g>
    </g>
  ),
  music: (
    <g className={s.spin}>
      <circle cx="50" cy="50" r="46" />
      <circle className={s.groove} cx="50" cy="50" r="37" />
      <circle className={s.groove} cx="50" cy="50" r="29" />
      <circle className={s.light} cx="50" cy="50" r="17" />
      <circle cx="50" cy="50" r="3.5" />
      <rect x="48.5" y="36" width="3" height="7" rx="1.5" />
    </g>
  ),
  hobbies: (
    <g>
      <ellipse className={s.shadow} cx="50" cy="93" rx="22" ry="4" />
      <g className={s.bounce}>
        <circle cx="50" cy="66" r="25" />
        <path className={s.arc} d="M27 58q23 18 46 0M50 41v50" />
      </g>
    </g>
  ),
};

/** A small moving picture for a category. Decorative: the title always sits beside it. */
export function Glyph({
  icon,
  className = "",
}: {
  icon?: CategoryIcon | undefined;
  className?: string | undefined;
}) {
  return (
    <svg viewBox="0 0 100 100" className={`${s.glyph} ${className}`} aria-hidden="true">
      {icon ? (
        shapes[icon]
      ) : (
        <rect className={s.spin} x="20" y="20" width="60" height="60" rx="14" />
      )}
    </svg>
  );
}
