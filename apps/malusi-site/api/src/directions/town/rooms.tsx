import { cycle } from "~/lib/seeded";
import s from "./town.module.css";

/** Furniture, drawn on a 160 × 90 floor strip. */
const Plant = () => (
  <>
    <path
      className={s.leafDark}
      d="M80 52Q48 44 40 12Q74 14 80 52ZM80 52Q112 44 120 12Q86 14 80 52Z"
    />
    <path className={s.leaf} d="M80 54Q62 26 80 0Q98 26 80 54Z" />
    <path className={s.pot} d="M60 52H100L94 90H66Z" />
  </>
);
const Armchair = () => (
  <>
    <path className={s.chair} d="M42 22Q42 6 58 6H102Q118 6 118 22V48H42Z" />
    <path
      className={s.chairDark}
      d="M28 38Q28 28 38 28T48 38V56H112V38Q112 28 122 28T132 38V80H28Z"
    />
    <path className={s.leg} d="M36 80H44V90H36ZM116 80H124V90H116Z" />
  </>
);
const FloorLamp = () => (
  <>
    <path className={s.leg} d="M77 20H83V84H77ZM60 84H100V90H60Z" />
    <path className={s.lampShade} d="M62-14H98L112 24H48Z" />
  </>
);
const Shelf = () => (
  <>
    <path className={s.wood} d="M24 6H136V90H24Z" />
    <path className={s.shelfGap} d="M31 13H129V43H31ZM31 51H129V83H31Z" />
    <path className={s.chair} d="M36 19H46V43H36ZM60 23H68V43H60ZM96 57H106V83H96Z" />
    <path className={s.lampShade} d="M48 15H57V43H48ZM84 60H93V83H84Z" />
    <path className={s.leaf} d="M108 26H120V43H108ZM38 56H50V83H38Z" />
  </>
);
const Cat = () => (
  <>
    <path className={s.rug} d="M10 82H150L140 90H20Z" />
    <path
      className={s.cat}
      d="M58 82Q52 58 72 50Q66 40 68 26L77 33H89L98 26Q100 40 94 50Q110 60 106 82ZM104 80Q130 82 126 58Q124 50 118 54Q122 72 102 72Z"
    />
  </>
);
const Table = () => (
  <>
    <path className={s.wood} d="M22 46H138V54H22ZM32 54H40V90H32ZM120 54H128V90H120Z" />
    <path className={s.pot} d="M70 24H90L86 46H74Z" />
    <path className={s.leaf} d="M80 26Q62 16 64 0Q82 4 80 26Q98 18 100 2Q80 6 80 26Z" />
  </>
);

const furniture = [Plant, Armchair, FloorLamp, Cat, Table, Shelf] as const;

export function Furniture({ index }: { index: number }) {
  const Piece = cycle(furniture, index);
  return (
    <svg viewBox="0 -16 160 106" className={s.furniture} aria-hidden>
      <Piece />
    </svg>
  );
}
