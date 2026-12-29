"use client";

import { useMachine } from "@xstate/react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { pour } from "./liquid";
import s from "./mercury.module.css";
import { type Drop, float } from "./orbit";
import { stageMachine } from "./stage.machine";

export interface Moon {
  readonly slug: string;
  readonly title: string;
  readonly href: string;
}

/** Where the spheres stand in the first HTML, before the stage has been measured. */
const FIRST = { width: 100, height: 100 };

/**
 * A pool of mercury with the categories in orbit around it. The names are ordinary links;
 * the canvas is only a picture drawn under them and never takes a pointer event.
 */
export function Stage({ moons }: { moons: ReadonlyArray<Moon> }) {
  const [state, send, actor] = useMachine(stageMachine);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const links = useRef<Array<HTMLElement | null>>([]);
  const count = moons.length;

  useEffect(() => {
    const box = stage.current;
    const surface = canvas.current;
    if (!box || !surface) return;
    const liquid = pour(surface);
    let size = { width: box.clientWidth, height: box.clientHeight };
    let seconds = 4;
    let last = 0;
    let frame = 0;
    let pointer: Drop | undefined;
    let tail: Drop | undefined;

    const draw = () => {
      const { core, moons: around } = float(size, count, seconds, actor.getSnapshot().context.held);
      around.forEach(({ x, y, r }, index) => {
        const link = links.current[index];
        if (!link) return;
        link.style.translate = `calc(${x.toFixed(1)}px - 50%) ${(y - r).toFixed(1)}px`;
        link.style.setProperty("--r", `${r.toFixed(1)}px`);
      });
      // A loose drop trails the pointer and melts into whatever it meets.
      if (pointer) {
        const from = tail ?? pointer;
        tail = {
          x: from.x + (pointer.x - from.x) * 0.09,
          y: from.y + (pointer.y - from.y) * 0.09,
          r: from.r + (pointer.r - from.r) * 0.09,
        };
      }
      liquid?.draw(tail ? [...core, ...around, tail] : [...core, ...around], seconds);
    };
    const tick = (now: number) => {
      const passed = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (actor.getSnapshot().matches({ motion: "flowing" })) seconds += passed;
      draw();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      cancelAnimationFrame(frame);
      const snapshot = actor.getSnapshot();
      if (snapshot.matches({ motion: "still" }) || snapshot.matches({ motion: "asleep" })) {
        draw();
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const at = box.getBoundingClientRect();
      pointer = { x: event.clientX - at.left, y: event.clientY - at.top, r: 26 };
      tail ??= { ...pointer, r: 0 };
    };
    const onLeave = () => {
      if (pointer) pointer = { ...pointer, r: 0 };
    };
    const onLost = () => send({ type: "GL_LOST" });

    const resized = new ResizeObserver(() => {
      size = { width: box.clientWidth, height: box.clientHeight };
      liquid?.resize(size.width, size.height);
      draw();
    });
    const seen = new IntersectionObserver(([entry]) => {
      send({ type: entry?.isIntersecting ? "SEEN" : "HIDDEN" });
    });
    const running = actor.subscribe(run);
    resized.observe(box);
    seen.observe(box);
    box.addEventListener("pointermove", onMove);
    box.addEventListener("pointerleave", onLeave);
    surface.addEventListener("webglcontextlost", onLost);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) send({ type: "STILL" });
    if (liquid) send({ type: "GL_READY" });
    run();
    return () => {
      cancelAnimationFrame(frame);
      running.unsubscribe();
      resized.disconnect();
      seen.disconnect();
      box.removeEventListener("pointermove", onMove);
      box.removeEventListener("pointerleave", onLeave);
      surface.removeEventListener("webglcontextlost", onLost);
    };
  }, [actor, count, send]);

  const first = float(FIRST, count, 4);
  return (
    <div
      ref={stage}
      className={s.stage}
      data-surface={state.matches({ surface: "liquid" }) ? "liquid" : "css"}
    >
      <canvas ref={canvas} aria-hidden />
      <span className={s.heart} aria-hidden />
      {count > 0 && (
        <nav aria-label="Categories">
          {moons.map(({ slug, title, href }, index) => (
            <Link
              key={slug}
              ref={(node) => {
                links.current[index] = node;
              }}
              href={href}
              className={s.moon}
              style={{ left: 0, top: 0, translate: `${first.moons[index]?.x ?? 0}cqi 0` }}
              onPointerEnter={() => send({ type: "HOLD", index })}
              onPointerLeave={() => send({ type: "RELEASE" })}
              onFocus={() => send({ type: "HOLD", index })}
              onBlur={() => send({ type: "RELEASE" })}
            >
              <span className={s.ball} aria-hidden />
              <span className={s.moonName}>{title}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
