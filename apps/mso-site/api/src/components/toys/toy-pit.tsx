"use client";

import { type PointerEvent, useEffect, useRef } from "react";
import { requestDrop } from "./request-drop";
import { createScene, type Scene } from "./scene";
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
 * when the toys arrive. They load once the box is near the screen and the page is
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
  const scene = useRef<Scene | undefined>(undefined);
  const toys = allToys.slice(0, count);

  useEffect(() => {
    const element = box.current;
    if (element === null) return;
    const nodes = [...element.querySelectorAll<SVGElement>("[data-toy]")];
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let onScreen = false;
    let width = 0;
    let cancelLoad: (() => void) | undefined;
    /** Goes up whenever a scene still being prepared is no longer wanted. */
    let version = 0;

    const clear = () => {
      version += 1;
      scene.current?.destroy();
      scene.current = undefined;
    };
    const fill = async () => {
      clear();
      const wanted = version;
      const nextWidth = element.clientWidth;
      const size = { width: nextWidth, height: element.clientHeight };
      // Layout may not have a width yet (fonts / grid). Retry via ResizeObserver
      // rather than marking the load finished and never trying again.
      if (nextWidth === 0) {
        cancelLoad = undefined;
        return;
      }
      width = nextWidth;
      const drop = await requestDrop({ count, ...size });
      if (wanted !== version) return;
      const next = createScene(nodes, allToys.slice(0, count), drop, size);
      scene.current = next;
      if (onScreen) next.play();
    };
    const load = () => {
      if (cancelLoad !== undefined || reduced.matches) return;
      cancelLoad = whenIdle(() => {
        // Without the library the box just stays empty, which costs a visitor nothing.
        fill().catch(() => {});
      });
    };

    const seen = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false;
        if (!onScreen) return scene.current?.pause();
        load();
        scene.current?.play();
      },
      { rootMargin: "100px" },
    );
    seen.observe(element);
    // Height alone changes when a phone's address bar hides, so only width starts it over.
    // A zero-width first attempt leaves `width` at 0 so the next non-zero size can load.
    const resized = new ResizeObserver(() => {
      if (reduced.matches) return;
      const nextWidth = element.clientWidth;
      if (nextWidth === 0) return;
      if (width === 0) load();
      else if (nextWidth !== width) void fill();
    });
    resized.observe(element);
    const onPreference = () => {
      if (reduced.matches) clear();
      else if (cancelLoad !== undefined) void fill();
      else if (onScreen) load();
    };
    reduced.addEventListener("change", onPreference);

    return () => {
      cancelLoad?.();
      seen.disconnect();
      resized.disconnect();
      reduced.removeEventListener("change", onPreference);
      clear();
    };
  }, [count]);

  const at = (event: PointerEvent): [number, number] => {
    const bounds = box.current?.getBoundingClientRect();
    return [event.clientX - (bounds?.left ?? 0), event.clientY - (bounds?.top ?? 0)];
  };
  const release = () => scene.current?.release();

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
            scene.current?.grab(index, ...at(event));
          }}
          onPointerMove={(event) => scene.current?.drag(...at(event))}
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
