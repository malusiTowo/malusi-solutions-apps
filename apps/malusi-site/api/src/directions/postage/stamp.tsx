import type { CategoryIcon } from "@malusi-site/core/content";
import type { CSSProperties, ReactNode } from "react";
import { cancelBars, rosette, ROSETTES, shading, STAMP } from "./engrave";
import s from "./postage.module.css";

export const issue = (index: number) =>
  ({ "--ink": `var(--issue-${(index % 5) + 1})`, "--index": index }) as CSSProperties;

/** The engraved plates, drawn once per page and printed from by reference. */
export const Plates = () => (
  <svg className={s.plates} aria-hidden>
    <defs>
      {Array.from({ length: ROSETTES }, (_, index) => (
        <path key={index} id={`rosette-${index}`} d={rosette(index)} />
      ))}
    </defs>
  </svg>
);

export const Rosette = ({ index, radius }: { index: number; radius: number }) => (
  <use
    href={`#rosette-${index % ROSETTES}`}
    className={s.fine}
    transform={`scale(${radius / 100})`}
    strokeWidth={70 / radius}
  />
);

/** Vignettes on a 200 × 200 field: `solid` is inked in full, `cut` is left as paper. */
const vignettes: Record<CategoryIcon | "plain", { solid: string; cut?: string }> = {
  companies: {
    solid:
      "M100 14L186 62V76H14V62ZM22 84H46V160H22ZM62 84H86V160H62ZM114 84H138V160H114ZM154 84H178V160H154ZM14 166H186V178H14ZM4 184H196V196H4Z",
    cut: "M100 34A13 13 0 1 1 99 34ZM30 90H34V156H30ZM70 90H74V156H70ZM122 90H126V156H122ZM162 90H166V156H162Z",
  },
  films: {
    solid:
      "M62 8A42 42 0 1 1 61 8ZM140 22A34 34 0 1 1 139 22ZM26 98H156V170H26ZM160 122L196 100V168L160 146ZM70 176H112L132 198H50Z",
    cut: "M62 22A9 9 0 1 1 61 22ZM62 60A9 9 0 1 1 61 60ZM42 41A9 9 0 1 1 41 41ZM82 41A9 9 0 1 1 81 41ZM140 32A7 7 0 1 1 139 32ZM140 66A7 7 0 1 1 139 66ZM123 49A7 7 0 1 1 122 49ZM157 49A7 7 0 1 1 156 49ZM40 112H100V122H40ZM40 130H84V136H40Z",
  },
  photography: {
    solid: "M8 54H52L68 28H132L148 54H192V172H8ZM22 36H44V50H22Z",
    cut: "M100 64A48 48 0 1 1 99 64ZM100 76A36 36 0 1 0 101 76ZM100 92A20 20 0 1 1 99 92ZM162 66H180V78H162ZM18 160H182V164H18Z",
  },
  music: {
    solid:
      "M196 14Q120 22 96 82L82 118H98L108 90Q136 60 196 86ZM10 124H156V188H10ZM2 188H164V198H2ZM84 108H96V124H84ZM22 112H72V120H22Z",
    cut: "M182 30Q142 42 124 74Q152 58 184 70ZM24 138H142V142H24ZM24 172H142V176H24ZM83 148A8 8 0 1 1 82 148Z",
  },
  hobbies: {
    solid:
      "M100 6A66 72 0 0 1 166 78Q162 118 124 146H76Q38 118 34 78A66 72 0 0 1 100 6ZM82 150H86V168H82ZM114 150H118V168H114ZM80 168H120V194H80Z",
    cut: "M97 8H103V146H97ZM68 18Q48 78 84 146H89Q58 78 74 14ZM132 18Q152 78 116 146H111Q142 78 126 14ZM84 176H116V180H84Z",
  },
  plain: {
    solid: "M8 44H192V156H8Z",
    cut: "M8 44L100 118L192 44V54L100 128L8 54Z",
  },
};

/** One engraved stamp: a single ink, a rosette, a vignette and a value. */
export function StampArt({
  index,
  plate = index,
  icon,
  value,
  name,
}: {
  index: number;
  plate?: number;
  icon: CategoryIcon | undefined;
  value: number;
  name: string;
}) {
  const { width, height } = STAMP;
  const { solid, cut } = vignettes[icon ?? "plain"];
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={s.art} aria-hidden>
      <path className={s.shade} d={shading(width - 28, 268)} transform="translate(14 14)" />
      <g transform="translate(150 142)">
        <circle className={s.paper} r="132" />
        <Rosette index={plate} radius={132} />
        <circle className={s.paper} r="82" />
        <circle className={s.rule} r="82" />
        <circle className={s.fineRule} r="76" />
      </g>
      <g transform="translate(93 85) scale(0.57)">
        <path className={s.solid} d={solid} />
        {cut && <path className={s.paper} d={cut} />}
      </g>
      <path className={s.frame} d="M14 14H286V282H14Z" />
      <path className={s.solid} d="M10 286H290V350H10Z" />
      <text className={s.value} x="276" y="334" textAnchor="end">
        {value}
      </text>
      <text className={s.country} x="24" y="325" textLength={name.length > 8 ? 180 : undefined}>
        {name}
      </text>
    </svg>
  );
}

/** Paper with a perforated edge. The shadow sits outside so the holes do not clip it. */
export function Stamp({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`${s.stamp} ${className}`}>
      <div className={s.perforated}>{children}</div>
    </div>
  );
}

/** A postmark: ring, wavy bars and whatever is written in the ring. */
export function Postmark({ children, className = "" }: { children: string; className?: string }) {
  return (
    <svg viewBox="0 0 420 150" className={`${s.postmark} ${className}`} aria-hidden>
      <circle cx="75" cy="75" r="70" />
      <circle cx="75" cy="75" r="46" />
      <path id="postmark-ring" d="M75 21A54 54 0 1 1 74.9 21" stroke="none" />
      <text>
        <textPath href="#postmark-ring" textLength="325">
          {`${children} · ${children} · `}
        </textPath>
      </text>
      <path d="M44 75H106M75 44V106" />
      <path d={cancelBars(240)} transform="translate(152 28)" />
    </svg>
  );
}
