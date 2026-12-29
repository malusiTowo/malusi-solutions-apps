import type { ServiceSlug } from "@mso-site/core/content";
import type { ReactNode } from "react";
import styles from "./machine.module.css";

const GREEN = "var(--green)";
const PINK = "var(--pink)";
const ORANGE = "var(--orange)";
const YELLOW = "var(--yellow)";
const INK = "var(--ink)";
const LILAC = "var(--lilac)";

/** A toy machine per service. `data-part` pieces shift when the tile they sit in is hovered or focused. */
const machines: Record<ServiceSlug, ReactNode> = {
  "mobile-apps": (
    <>
      <rect x="120" y="12" width="160" height="276" rx="44" fill={INK} />
      <rect x="142" y="34" width="116" height="232" rx="26" fill={LILAC} />
      <rect data-part="a" x="96" y="70" width="150" height="50" rx="25" fill={PINK} />
      <rect data-part="b" x="160" y="132" width="150" height="50" rx="25" fill={YELLOW} />
      <circle data-part="c" cx="200" cy="222" r="34" fill={ORANGE} />
    </>
  ),
  "web-apps": (
    <>
      <g data-part="a">
        <rect x="150" y="24" width="220" height="160" rx="22" fill={PINK} />
        <circle cx="342" cy="50" r="11" fill={INK} />
      </g>
      <g data-part="b">
        <rect x="90" y="66" width="220" height="160" rx="22" fill={GREEN} />
        <circle cx="282" cy="92" r="11" fill={YELLOW} />
      </g>
      <g data-part="c">
        <rect x="30" y="108" width="220" height="160" rx="22" fill={INK} />
        <circle cx="222" cy="134" r="11" fill={ORANGE} />
        <path d="M58 240a42 42 0 0 1 84 0z" fill={LILAC} />
        <rect x="154" y="198" width="68" height="42" rx="10" fill={YELLOW} />
      </g>
    </>
  ),
  "ai-automation": (
    <>
      <rect x="0" y="248" width="560" height="18" rx="9" fill={YELLOW} />
      <g data-part="a">
        <path d="m34 184 38 64H-4z" fill={PINK} />
        <rect
          x="84"
          y="196"
          width="52"
          height="52"
          rx="8"
          fill={ORANGE}
          transform="rotate(-9 110 222)"
        />
      </g>
      <g data-part="c">
        <circle cx="386" cy="220" r="28" fill={YELLOW} />
        <circle cx="452" cy="220" r="28" fill={YELLOW} />
        <circle cx="518" cy="220" r="28" fill={YELLOW} />
      </g>
      <path d="M150 248V126a96 96 0 0 1 192 0v122z" fill={INK} />
      <path d="M196 248V136a50 50 0 0 1 100 0v112z" fill={GREEN} />
      <circle cx="246" cy="138" r="24" fill={LILAC} />
    </>
  ),
  "bespoke-systems": (
    <>
      <path data-part="a" d="M60 20h100v64a36 36 0 0 0 0 72H60z" fill={INK} />
      <path data-part="b" d="M250 20h90v130H210a36 36 0 0 0 0-66V20z" fill={GREEN} />
      <path data-part="c" d="M60 190h170a44 44 0 0 1 0 88H60z" fill={LILAC} />
      <path data-part="d" d="M290 186a50 50 0 0 1 50 50v42h-50a46 46 0 0 1 0-92z" fill={PINK} />
    </>
  ),
};

export function Machine({ service }: { service: ServiceSlug }) {
  return (
    <svg
      viewBox={service === "ai-automation" ? "0 0 560 300" : "0 0 400 300"}
      className={styles.machine}
      data-service={service}
      aria-hidden
    >
      {machines[service]}
    </svg>
  );
}
