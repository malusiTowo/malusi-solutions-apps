"use client";

import { useMachine } from "@xstate/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type MouseEvent, useEffect, useRef } from "react";
import {
  type Direction,
  directionInfo,
  directionOf,
  directions,
  neighbour,
  numberOf,
  switchDirection,
} from "~/directions/directions";
import { switcherMachine } from "~/directions/switcher.machine";
import s from "./review.module.css";

const Chevron = ({ turn = 0 }: { turn?: number }) => (
  <svg viewBox="0 0 16 16" className={s.chevron} style={{ rotate: `${turn}deg` }} aria-hidden>
    <path d="M6 3l5 5-5 5" />
  </svg>
);

/** Moves between directions while staying on the same page (home or category). */
export function Switcher() {
  const pathname = usePathname();
  const at = directionOf(pathname);
  const [state, send] = useMachine(switcherMachine, { input: { current: at } });
  const picker = useRef<HTMLButtonElement>(null);

  useEffect(() => send({ type: "ARRIVED", at }), [at, pathname, send]);

  const open = state.matches({ picker: "open" });
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      send({ type: "CLOSE_PICKER" });
      picker.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, send]);

  const shown = state.context.target ?? state.context.current;
  const linkTo = (direction: Direction) => ({
    href: switchDirection(pathname, direction),
    onClick: (event: MouseEvent) => {
      // A modified click opens another tab; this page is not going anywhere.
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      send({ type: "SWITCH", to: direction });
    },
  });
  const step = (by: 1 | -1) => {
    const to = shown ? neighbour(shown, by) : by === 1 ? directions[0] : neighbour("metro", -1);
    return { ...linkTo(to), title: `${numberOf(to)}. ${directionInfo[to].label}` };
  };
  const tabs = directions.map((direction) => (
    <Link
      key={direction}
      {...linkTo(direction)}
      aria-current={direction === at ? "page" : undefined}
      data-shown={direction === shown || undefined}
    >
      <span className={s.number}>{numberOf(direction)}</span>
      {directionInfo[direction].label}
    </Link>
  ));

  return (
    <>
      <nav
        aria-label="Visual direction"
        className={s.switcher}
        aria-busy={state.matches({ navigation: "switching" })}
      >
        <Link {...step(-1)} className={s.step} aria-label="Previous direction">
          <Chevron turn={180} />
        </Link>
        <div className={s.tabs}>{tabs}</div>
        <button
          ref={picker}
          type="button"
          className={s.picker}
          aria-expanded={open}
          aria-controls="direction-picker"
          onClick={() => send({ type: "TOGGLE_PICKER" })}
        >
          {shown ? `${numberOf(shown)}. ${directionInfo[shown].label}` : "Pick a direction"}
          <Chevron turn={open ? -90 : 90} />
        </button>
        <Link {...step(1)} className={s.step} aria-label="Next direction">
          <Chevron />
        </Link>
      </nav>
      <nav
        id="direction-picker"
        aria-label="All directions"
        className={s.pickerList}
        hidden={!open}
      >
        {tabs}
      </nav>
    </>
  );
}
