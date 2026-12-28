"use client";

import { useMachine } from "@xstate/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { directionInfo, directionOf, directions, switchDirection } from "~/directions/directions";
import { switcherMachine } from "~/directions/switcher.machine";
import s from "./review.module.css";

/** Moves between directions while staying on the same page (home or category). */
export function Switcher() {
  const pathname = usePathname();
  const at = directionOf(pathname);
  const [state, send] = useMachine(switcherMachine, { input: { current: at } });

  useEffect(() => send({ type: "ARRIVED", at }), [at, pathname, send]);

  const shown = state.context.target ?? state.context.current;
  return (
    <nav
      aria-label="Visual direction"
      className={s.switcher}
      aria-busy={state.matches("switching")}
    >
      {directions.map((direction) => (
        <Link
          key={direction}
          href={switchDirection(pathname, direction)}
          aria-current={direction === at ? "page" : undefined}
          data-shown={direction === shown || undefined}
          onClick={(event) => {
            // A modified click opens another tab; this page is not going anywhere.
            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
            send({ type: "SWITCH", to: direction });
          }}
        >
          {directionInfo[direction].label}
        </Link>
      ))}
    </nav>
  );
}
