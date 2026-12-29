"use client";

import { useMachine } from "@xstate/react";
import { createContext, type CSSProperties, type ReactNode, useContext } from "react";
import { type Motif, patchAt } from "./patchwork";
import s from "./quilt.module.css";
import { quiltMachine } from "./quilt.machine";

const Shuffle = createContext<{ shuffle: number; reshuffle: () => void }>({
  shuffle: 0,
  reshuffle: () => {},
});

export function Quilt({ children }: { children: ReactNode }) {
  const [state, send] = useMachine(quiltMachine);
  return (
    <Shuffle
      value={{
        shuffle: state.context.shuffle,
        reshuffle: () => send({ type: "RESHUFFLE" }),
      }}
    >
      {children}
    </Shuffle>
  );
}

export function Reshuffle() {
  const { shuffle, reshuffle } = useContext(Shuffle);
  return (
    <button type="button" className={s.reshuffle} onClick={reshuffle}>
      <svg viewBox="0 0 100 100" style={{ rotate: `${shuffle * 90}deg` }} aria-hidden>
        <path d="M50 0A50 50 0 0 1 50 100V50H0A50 50 0 0 1 50 0Z" />
      </svg>
      Reshuffle
    </button>
  );
}

/** `f` is drawn in the figure colour and `a` in the accent, on a 100 × 100 tile. */
const drawings: Record<Motif, { f: string; a?: string }> = {
  quarter: { f: "M0 0H100A100 100 0 0 1 0 100Z" },
  arcs: {
    f: "M0 0H66A66 66 0 0 1 0 66ZM100 100H34A66 66 0 0 1 100 34Z",
    a: "M0 0H33A33 33 0 0 1 0 33ZM100 100H67A33 33 0 0 1 100 67Z",
  },
  half: { f: "M0 0H100L0 100Z" },
  rings: {
    f: "M0 0H100A100 100 0 0 1 0 100V75A75 75 0 0 0 75 0H50A50 50 0 0 1 0 50Z",
    a: "M0 0H25A25 25 0 0 1 0 25Z",
  },
  dot: {
    f: "M50 8A42 42 0 1 1 50 92A42 42 0 1 1 50 8Z",
    a: "M50 30A20 20 0 1 1 50 70A20 20 0 1 1 50 30Z",
  },
  leaf: { f: "M0 0A100 100 0 0 1 100 100A100 100 0 0 1 0 0Z" },
  geese: { f: "M0 50L50 0L100 50ZM0 100L50 50L100 100Z", a: "M0 0H50L0 50ZM100 0V50L50 0Z" },
  stripes: { f: "M0 0H20V100H0ZM40 0H60V100H40ZM80 0H100V100H80Z" },
  cross: {
    f: "M0 0L50 50L0 100ZM100 0L50 50L100 100Z",
    a: "M50 32A18 18 0 1 1 50 68A18 18 0 1 1 50 32Z",
  },
  checks: {
    f: "M0 0H50V50H0ZM50 50H100V100H50Z",
    a: "M25 12L38 25L25 38L12 25ZM75 62L88 75L75 88L62 75Z",
  },
};

/** One square of cloth. It turns a quarter when the pointer crosses it. */
export function Patch({
  place,
  className = "",
  quiet = false,
}: {
  place: number;
  className?: string;
  /** Two pale cloths only, for standing in for a picture. */
  quiet?: boolean;
}) {
  const { shuffle } = useContext(Shuffle);
  const { motif, turn, ground, figure, accent } = patchAt(place, quiet ? 0 : shuffle);
  const { f, a } = drawings[motif];
  return (
    <svg
      key={quiet ? undefined : shuffle}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className={`${s.patch} ${className}`}
      style={
        {
          "--ground": `var(--cloth-${quiet ? 3 + (place % 2) : ground})`,
          "--figure": `var(--cloth-${quiet ? 4 - (place % 2) : figure})`,
          "--accent": `var(--cloth-${quiet ? 3 + (place % 2) : accent})`,
          "--turn": `${turn * 90}deg`,
          "--place": place % 24,
        } as CSSProperties
      }
      aria-hidden
    >
      <g>
        <path className={s.figure} d={f} />
        {a && <path className={s.accent} d={a} />}
      </g>
    </svg>
  );
}

export function Patches({ from, count }: { from: number; count: number }) {
  return Array.from({ length: count }, (_, index) => <Patch key={index} place={from + index} />);
}
