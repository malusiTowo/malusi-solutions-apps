import type { ServiceSlug } from "@mso-site/core/content";
import styles from "./quilt.module.css";

const GREEN = "var(--green)";
const PINK = "var(--pink)";
const ORANGE = "var(--orange)";
const YELLOW = "var(--yellow)";
const VIOLET = "var(--violet)";
const INK = "var(--ink)";
const LILAC = "var(--lilac)";

const quilts: Record<ServiceSlug, readonly string[]> = {
  "ai-automation": [VIOLET, YELLOW, PINK, INK],
  "mobile-apps": [GREEN, PINK, LILAC, INK],
  "web-apps": [ORANGE, INK, YELLOW, LILAC],
  "bespoke-systems": [YELLOW, GREEN, ORANGE, INK],
};

const patches = [
  "M0 0h50a50 50 0 0 1-50 50z",
  "M50 0v50H0A50 50 0 0 1 50 0z",
  "M0 25a25 25 0 0 1 50 0 25 25 0 0 1-50 0z",
  "M0 50 50 0v50z",
  "M0 0h50v25H0z",
  "M0 50V25a25 25 0 0 1 50 0v25z",
];

/** A quilt of toy shapes, standing in for a project picture. */
export function Quilt({
  service,
  across,
  down,
}: {
  service: ServiceSlug;
  across: number;
  down: number;
}) {
  const colours = quilts[service];
  const seed = service.length;
  return (
    <svg
      viewBox={`0 0 ${across * 50} ${down * 50}`}
      preserveAspectRatio="xMidYMid slice"
      className={styles.quilt}
      aria-hidden
    >
      {Array.from({ length: across * down }, (_, index) => {
        const pick = (index * 7 + seed * 3 + Math.floor(index / across) * 5) % 11;
        const ground = colours[(pick + seed) % colours.length];
        const shape = colours[(pick + seed + 1 + (index % 2)) % colours.length];
        return (
          <g
            key={index}
            transform={`translate(${(index % across) * 50} ${Math.floor(index / across) * 50})`}
          >
            <rect width="50.500" height="50.500" fill={ground} />
            <path d={patches[pick % patches.length]} fill={shape} />
          </g>
        );
      })}
    </svg>
  );
}
