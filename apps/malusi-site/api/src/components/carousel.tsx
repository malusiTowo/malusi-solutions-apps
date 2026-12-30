"use client";

import type { CategoryIcon } from "@malusi-site/core/content";
import Link from "next/link";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, useRef, useState } from "react";
import { wrap } from "~/lib/wrap";
import { sleeveStyle } from "~/theme/crate";
import styles from "./carousel.module.css";
import { Cover } from "./cover";
import { Disc } from "./disc";

export interface CarouselEntry {
  readonly title: string;
  readonly description: string;
  readonly href: string;
  readonly icon: CategoryIcon;
}

const SWIPE_PX = 40;

const Arrow = () => (
  <svg viewBox="0 0 40 40" aria-hidden>
    <path d="M8 20h24M21 8l12 12-12 12" />
  </svg>
);

/**
 * A shelf of sleeves to flick through with the buttons, the arrow keys, a swipe, or by
 * picking one. Every sleeve is a plain link, so all of them work without JavaScript.
 */
export function Carousel({
  label,
  entries,
}: {
  label: string;
  entries: ReadonlyArray<CarouselEntry>;
}) {
  const [front, setFront] = useState(Math.floor(entries.length / 2));
  const list = useRef<HTMLUListElement>(null);
  const swipeStart = useRef<number | null>(null);
  const current = entries[front];
  if (current === undefined) return null;

  const previous = wrap(front - 1, entries.length);
  const next = wrap(front + 1, entries.length);

  const onKeyDown = (event: KeyboardEvent) => {
    // With a modifier these are the browser's, such as Alt+Left to go back.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const target = event.key === "ArrowRight" ? next : previous;
    setFront(target);
    // Focus on a sleeve follows the front one, so Enter opens what is showing.
    if (list.current?.contains(event.target as Node)) {
      list.current.querySelectorAll("a")[target]?.focus({ preventScroll: true });
    }
  };

  /** A sleeve at the back comes forward on the first click and opens on the next. */
  const onSleeveClick = (event: MouseEvent, index: number) => {
    // Only a real pointer sees the shelf. `detail` is 0 for keyboards and screen readers.
    const plainClick = event.detail > 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    if (index === front || !plainClick) return;
    event.preventDefault();
    setFront(index);
  };

  return (
    <section
      className={styles.carousel}
      aria-roledescription="carousel"
      aria-label={label}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        swipeStart.current = event.pointerType === "mouse" ? null : event.clientX;
      }}
      onPointerCancel={() => {
        swipeStart.current = null;
      }}
      onPointerUp={(event) => {
        const moved = swipeStart.current === null ? 0 : event.clientX - swipeStart.current;
        swipeStart.current = null;
        if (Math.abs(moved) > SWIPE_PX) setFront(moved < 0 ? next : previous);
      }}
    >
      <ul ref={list} className={styles.sleeves}>
        {entries.map(({ title, href, icon }, index) => {
          const offset = index - front;
          return (
            <li
              key={href}
              data-front={offset === 0 || undefined}
              style={
                {
                  ...sleeveStyle(icon),
                  "--offset": offset,
                  "--side": Math.sign(offset),
                  "--away": Math.abs(offset),
                } as CSSProperties
              }
            >
              <Link
                href={href}
                // Only the front sleeve's page is fetched ahead, by the link under the shelf.
                prefetch={false}
                draggable={false}
                onClick={(event) => onSleeveClick(event, index)}
                onFocus={(event) => {
                  // Tabbing to a sleeve brings it forward. A click focuses it too, but quietly.
                  if (event.currentTarget.matches(":focus-visible")) setFront(index);
                }}
              >
                <Disc className={styles.peek} />
                <span className={styles.sleeve}>
                  <Cover icon={icon} className={styles.cover} />
                  <span className={styles.title}>{title}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <div className={styles.controls}>
        <button type="button" onClick={() => setFront(previous)} aria-label="Previous sleeve">
          <Arrow />
        </button>
        <div aria-live="polite">
          <Link href={current.href}>{current.title}</Link>
          <p dir="auto">{current.description}</p>
        </div>
        <button type="button" onClick={() => setFront(next)} aria-label="Next sleeve">
          <Arrow />
        </button>
      </div>
    </section>
  );
}
