"use client";

import { type ReactNode, useRef } from "react";
import s from "./zine.module.css";

/** How far the pink plate can slip from the blue one, in pixels. */
const SLIP = 14;

/**
 * Holds the page's two printing plates. Moving the pointer nudges the pink one out of
 * register; CSS reads the offset, so nothing renders again while it moves.
 */
export function Press({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={sheet}
      className={s.root}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || !sheet.current) return;
        const { style, clientWidth } = sheet.current;
        style.setProperty("--slip-x", `${((event.clientX / clientWidth) * 2 - 1) * SLIP}px`);
        style.setProperty("--slip-y", `${((event.clientY / window.innerHeight) * 2 - 1) * SLIP}px`);
      }}
    >
      {children}
    </div>
  );
}
