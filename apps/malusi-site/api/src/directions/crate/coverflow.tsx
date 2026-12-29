"use client";

import { useMachine } from "@xstate/react";
import Link from "next/link";
import { type CSSProperties, type KeyboardEvent, useRef } from "react";
import { Copy } from "~/components/copy";
import s from "./crate.module.css";
import { crateMachine } from "./crate.machine";
import { Cover, Disc, sleeveColours } from "./sleeve";

export interface Record {
  readonly slug: string;
  readonly title: string;
  readonly description: string;
  readonly href: string;
}

const Arrow = () => (
  <svg viewBox="0 0 40 40" aria-hidden>
    <path d="M8 20h24M21 8l12 12-12 12" />
  </svg>
);

const SWIPE = 40;

/** A crate of sleeves: flick with the buttons, the arrow keys, a swipe or by picking one. */
export function Coverflow({ records }: { records: ReadonlyArray<Record> }) {
  const [state, send] = useMachine(crateMachine, {
    input: { count: records.length, front: Math.floor(records.length / 2) },
  });
  const from = useRef<number | null>(null);
  const { front } = state.context;
  const current = records[front];
  if (!current) return null;

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") send({ type: "NEXT" });
    if (event.key === "ArrowLeft") send({ type: "PREVIOUS" });
  };

  return (
    <section
      className={s.crate}
      aria-label="Categories"
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        from.current = event.pointerType === "mouse" ? null : event.clientX;
      }}
      onPointerUp={(event) => {
        const moved = from.current === null ? 0 : event.clientX - from.current;
        from.current = null;
        if (Math.abs(moved) > SWIPE) send({ type: moved < 0 ? "NEXT" : "PREVIOUS" });
      }}
    >
      <ul className={s.flow}>
        {records.map((record, index) => {
          const offset = index - front;
          return (
            <li
              key={record.slug}
              data-front={offset === 0 || undefined}
              style={
                {
                  ...sleeveColours(index),
                  "--offset": offset,
                  "--side": Math.sign(offset),
                  "--away": Math.abs(offset),
                } as CSSProperties
              }
            >
              <Link
                href={record.href}
                draggable={false}
                onClick={(event) => {
                  if (offset === 0) return;
                  // A sleeve at the back comes to the front first; the next click opens it.
                  event.preventDefault();
                  send({ type: "PULL", index });
                }}
              >
                <Disc className={s.peek} />
                <span className={s.sleeve}>
                  <Cover index={index} />
                  <span className={s.sleeveTitle}>{record.title}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className={s.controls}>
        <button type="button" onClick={() => send({ type: "PREVIOUS" })} aria-label="Previous">
          <Arrow />
        </button>
        <p aria-live="polite">
          <Link href={current.href}>{current.title}</Link>
          <Copy>{current.description}</Copy>
        </p>
        <button type="button" onClick={() => send({ type: "NEXT" })} aria-label="Next">
          <Arrow />
        </button>
      </div>
    </section>
  );
}
