"use client";

import { useMachine } from "@xstate/react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
} from "react";
import s from "./desktop.module.css";
import { type PixelName, Pixels } from "./pixels";
import { windowsMachine } from "./windows.machine";

export interface Program {
  readonly id: string;
  readonly title: string;
  readonly icon: PixelName;
  readonly body: ReactNode;
}

const STEP = 24;
const arrows: Record<string, readonly [number, number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};

/** Icons on the desktop and the windows they open. Narrow screens stack the windows. */
export function Workspace({
  programs,
  open,
}: {
  programs: ReadonlyArray<Program>;
  open: ReadonlyArray<string>;
}) {
  const [state, send] = useMachine(windowsMachine, { input: { open } });
  const { stack } = state.context;
  const desk = useRef<HTMLDivElement>(null);
  const grip = useRef<{ x: number; y: number } | null>(null);
  const opened = useRef<string | null>(null);

  const top = stack.at(-1)?.id;
  useEffect(() => {
    // Only after a click on an icon: loading the page must not steal focus.
    if (!opened.current || opened.current !== top) return;
    opened.current = null;
    document.getElementById(`window-${top}`)?.focus();
  }, [top]);

  const move = (id: string, bar: Element, x: number, y: number) => {
    const area = desk.current?.getBoundingClientRect();
    if (!area) return;
    const at = bar.getBoundingClientRect();
    send({
      type: "MOVE",
      id,
      x,
      y,
      room: {
        left: at.left - area.left,
        right: area.right - at.right,
        up: at.top - area.top,
        down: area.bottom - at.bottom,
      },
    });
  };

  return (
    <div ref={desk} className={s.desk}>
      <ul className={s.icons} aria-label="Desktop">
        {programs.map(({ id, title, icon }) => (
          <li key={id}>
            <button
              type="button"
              aria-expanded={stack.some((window) => window.id === id)}
              onClick={() => {
                opened.current = id;
                send({ type: "OPEN", id });
              }}
            >
              <Pixels name={icon} />
              <span>{title}</span>
            </button>
          </li>
        ))}
      </ul>
      {programs.map(({ id, title, icon, body }, index) => {
        const depth = stack.findIndex((window) => window.id === id);
        const placed = stack[depth];
        if (!placed) return null;
        return (
          <section
            key={id}
            id={`window-${id}`}
            tabIndex={-1}
            aria-label={title}
            className={s.window}
            data-top={id === top || undefined}
            data-program={id}
            style={
              {
                "--x": `${placed.x}px`,
                "--y": `${placed.y}px`,
                "--slot": index,
                "--depth": depth + 1,
              } as CSSProperties
            }
            onPointerDownCapture={() => send({ type: "FOCUS", id })}
            onFocus={() => send({ type: "FOCUS", id })}
          >
            <div className={s.tab}>
              <button
                type="button"
                className={s.close}
                aria-label={`Close ${title}`}
                onClick={() => send({ type: "CLOSE", id })}
              />
              <button
                type="button"
                className={s.grip}
                aria-label={`Move ${title}. Drag it, or use the arrow keys.`}
                onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  grip.current = { x: event.clientX, y: event.clientY };
                }}
                onPointerMove={(event: PointerEvent<HTMLButtonElement>) => {
                  if (!grip.current) return;
                  move(
                    id,
                    event.currentTarget,
                    event.clientX - grip.current.x,
                    event.clientY - grip.current.y,
                  );
                  grip.current = { x: event.clientX, y: event.clientY };
                }}
                onPointerUp={() => {
                  grip.current = null;
                }}
                onPointerCancel={() => {
                  grip.current = null;
                }}
                onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
                  const by = arrows[event.key];
                  if (!by) return;
                  event.preventDefault();
                  move(id, event.currentTarget, ...by);
                }}
              >
                {title}
              </button>
              <span className={s.tabTitle}>
                <Pixels name={icon} />
                {title}
              </span>
            </div>
            <div className={s.pane}>{body}</div>
          </section>
        );
      })}
    </div>
  );
}
