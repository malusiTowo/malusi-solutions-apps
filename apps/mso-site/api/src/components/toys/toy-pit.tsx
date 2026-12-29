"use client";

import { type PointerEvent, useEffect, useRef } from "react";
import type { Pit } from "./pit";
import { StillPit } from "./still-pit";
import { ToyArt } from "./toy-art";
import styles from "./toy-pit.module.css";
import { toys as allToys } from "./toys";

const whenIdle = (run: () => void): (() => void) => {
  if (typeof requestIdleCallback === "undefined") {
    const timer = setTimeout(run, 300);
    return () => clearTimeout(timer);
  }
  const handle = requestIdleCallback(run, { timeout: 2000 });
  return () => cancelIdleCallback(handle);
};

/**
 * Toy blocks to pick up and throw. Decoration only, so it is hidden from assistive
 * technology and nothing depends on it. The box has a fixed size, so nothing moves
 * when the toys arrive. Physics load once the pit is near the screen and the page is
 * idle, and stop when it leaves. Where motion is reduced or scripts are off, a still
 * picture takes their place and the physics never load.
 */
export function ToyPit({
  count = allToys.length,
  className = "",
}: {
  count?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pit = useRef<Pit | undefined>(undefined);
  const wake = useRef(() => {});
  const toys = allToys.slice(0, count);

  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const nodes = [...element.querySelectorAll<SVGElement>("[data-toy]")];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    let width = 0;
    let frame = 0;
    let last = 0;
    let cancelLoad: (() => void) | undefined;
    let disposed = false;

    const draw = (current: Pit) => {
      for (const [index, pose] of current.poses().entries()) {
        const node = nodes[index];
        if (node === undefined) continue;
        node.style.transform = `translate(${pose.x}px, ${pose.y}px) rotate(${pose.angle}rad)`;
        node.style.visibility = "visible";
      }
    };
    const tick = (now: number) => {
      const current = pit.current;
      if (current === undefined) return;
      current.advance(now - last);
      last = now;
      draw(current);
      frame = current.settled() ? 0 : requestAnimationFrame(tick);
    };
    const run = () => {
      if (frame !== 0 || pit.current === undefined || !onScreen || reduced.matches) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const pause = () => {
      cancelAnimationFrame(frame);
      frame = 0;
    };
    const stop = () => {
      pause();
      pit.current?.destroy();
      pit.current = undefined;
    };

    const fill = async () => {
      const { createPit } = await import("./pit");
      if (disposed || reduced.matches || element.clientWidth === 0) return;
      stop();
      width = element.clientWidth;
      const next = createPit(allToys.slice(0, count), width, element.clientHeight);
      for (const [index, pose] of next.poses().entries()) {
        const node = nodes[index];
        const toy = allToys[index];
        if (node === undefined || toy === undefined) continue;
        node.style.width = `${toy.w * next.unit}px`;
        node.style.transformOrigin = `${pose.origin.x}px ${pose.origin.y}px`;
      }
      pit.current = next;
      run();
    };
    const load = () => {
      if (cancelLoad !== undefined || reduced.matches) return;
      cancelLoad = whenIdle(() => {
        // Without the library the box just stays empty, which costs a visitor nothing.
        fill().catch(() => {});
      });
    };

    wake.current = run;
    const seen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false;
        if (!onScreen) return pause();
        load();
        run();
      },
      { rootMargin: "100px" },
    );
    seen.observe(element);
    // Height alone changes when a phone's address bar hides, so only width starts it over.
    const resized = new ResizeObserver(() => {
      if (pit.current !== undefined && element.clientWidth !== width) void fill();
    });
    resized.observe(element);
    const onPreference = () => {
      if (reduced.matches) stop();
      else if (cancelLoad !== undefined) void fill();
      else if (onScreen) load();
    };
    reduced.addEventListener("change", onPreference);

    return () => {
      disposed = true;
      cancelLoad?.();
      seen.disconnect();
      resized.disconnect();
      reduced.removeEventListener("change", onPreference);
      stop();
    };
  }, [count]);

  const at = (event: PointerEvent): [number, number] => {
    const bounds = box.current?.getBoundingClientRect();
    return [event.clientX - (bounds?.left ?? 0), event.clientY - (bounds?.top ?? 0)];
  };
  const release = () => pit.current?.release();

  return (
    <div ref={box} className={`${styles.pit} ${className}`} aria-hidden>
      {toys.map((toy, index) => (
        <svg
          key={toy.id}
          data-toy={toy.id}
          className={styles.toy}
          viewBox={`0 0 ${toy.w * 100} ${toy.h * 100}`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pit.current?.grab(index, ...at(event));
            wake.current();
          }}
          onPointerMove={(event) => pit.current?.drag(...at(event))}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <ToyArt toy={toy} />
        </svg>
      ))}
      <StillPit count={count} />
    </div>
  );
}
