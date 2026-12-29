"use client";

import { useEffect, useRef } from "react";
import { blankFrame, drawFilm, type Film, type Frame } from "./films";

const FACE = '800 {size}px "Overpass Variable", sans-serif';
/** How long a board keeps moving once it's in view, unless it has its own pause button. */
const RUN_FOR = 5;
/** Where films start and, a run later, come to rest: a moment when all of them are complete. */
const COMPLETE = 2.5;

const measure = (() => {
  let context: CanvasRenderingContext2D | null = null;
  return () => {
    context ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    return context;
  };
})();

/** Sets the words as large as they'll go, then keeps the dots the letters cover. */
const setWords = (frame: Frame, lines: readonly string[], width: number, height: number) => {
  const context = measure();
  if (context === null) return;
  const { canvas } = context;
  canvas.width = frame.cols;
  canvas.height = frame.rows;
  const face = (size: number) => FACE.replace("{size}", String(size));
  let size = Math.floor(height / (lines.length * 0.86));
  for (; size > 7; size -= 1) {
    context.font = face(size);
    if (Math.max(...lines.map((line) => context.measureText(line).width)) <= width) break;
  }
  context.font = face(size);
  context.textBaseline = "alphabetic";
  const leading = size * 0.92;
  const top = (height - leading * (lines.length - 1) - size * 0.7) / 2 + size * 0.7;
  for (const [index, line] of lines.entries()) {
    context.fillText(line, 1, Math.round(top + index * leading));
  }
  const { data } = context.getImageData(0, 0, frame.cols, frame.rows);
  for (let dot = 0; dot < frame.dots.length; dot += 1) {
    if ((data[dot * 4 + 3] ?? 0) > 105) frame.dots[dot] = 1;
  }
};

/**
 * A flip-dot display: a grid of discs that turn over to show words and moving
 * pictures. The pointer turns over the discs it passes.
 */
export function DotBoard({
  film,
  words = [],
  pitch,
  label,
  on = "#e9f53b",
  off = "#262620",
  className,
  playing,
}: {
  film?: Film;
  words?: readonly string[];
  /** Distance between discs, in pixels. */
  pitch: number;
  label?: string;
  on?: string;
  off?: string;
  className?: string | undefined;
  /** Set when the page offers a pause button; otherwise the board stops by itself. */
  playing?: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const turned = useRef<Float32Array | null>(null);
  const clock = useRef(COMPLETE);
  const text = words.join("\n");

  useEffect(() => {
    const element = holder.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (element === null || surface === null || !context) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lines = text === "" ? [] : text.split("\n");
    let cols = 0;
    let rows = 0;
    let lettering = blankFrame(0, 0);
    let area = { x: 0, y: 0, w: 0, h: 0 };
    let pointer: { x: number; y: number } | undefined;
    let frame = 0;
    let last = 0;
    let left = 0;
    let visible = false;

    const layout = () => {
      cols = Math.max(1, Math.floor(element.clientWidth / pitch));
      rows = Math.max(1, Math.floor(element.clientHeight / pitch));
      const scale = Math.min(window.devicePixelRatio, 2);
      surface.width = cols * pitch * scale;
      surface.height = rows * pitch * scale;
      surface.style.width = `${cols * pitch}px`;
      surface.style.height = `${rows * pitch}px`;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      if (turned.current?.length !== cols * rows) turned.current = new Float32Array(cols * rows);
      lettering = blankFrame(cols, rows);
      const stacked = film !== undefined && lines.length > 0 && cols < 90 && rows > 24;
      const wordWidth =
        film === undefined ? cols - 2 : stacked ? cols - 2 : Math.floor(cols * 0.62);
      const wordHeight = stacked ? Math.floor(rows * 0.5) : rows;
      if (lines.length > 0) setWords(lettering, lines, wordWidth, wordHeight);
      if (lines.length === 0) area = { x: 0, y: 0, w: cols, h: rows };
      else if (stacked) area = { x: 2, y: wordHeight + 1, w: cols - 4, h: rows - wordHeight - 3 };
      else {
        const margin = rows > 24 ? 3 : 1;
        area = { x: wordWidth + 2, y: margin, w: cols - wordWidth - 4, h: rows - margin * 2 };
      }
    };

    const paint = (step: number) => {
      const state = turned.current;
      if (state === null) return false;
      const picture = blankFrame(cols, rows);
      picture.dots.set(lettering.dots);
      if (film !== undefined) drawFilm(film, picture, area, clock.current);
      let moving = false;
      const radius = pitch * 0.42;
      for (let dot = 0; dot < state.length; dot += 1) {
        const col = dot % cols;
        const row = Math.floor(dot / cols);
        let target = picture.dots[dot] ?? 0;
        if (pointer !== undefined && Math.hypot(col - pointer.x, row - pointer.y) < 2.6) {
          target = 1 - target;
        }
        const now = state[dot] ?? 0;
        const next = now < target ? Math.min(target, now + step) : Math.max(target, now - step);
        if (next !== target) moving = true;
        state[dot] = next;
        const x = (col + 0.5) * pitch;
        const y = (row + 0.5) * pitch;
        context.clearRect(x - pitch / 2, y - pitch / 2, pitch, pitch);
        context.fillStyle = next > 0.5 ? on : off;
        context.beginPath();
        context.ellipse(
          x,
          y,
          Math.max(radius * Math.abs(Math.cos(next * Math.PI)), 0.6),
          radius,
          0,
          0,
          7,
        );
        context.fill();
      }
      return moving;
    };

    const running = () => !still && film !== undefined && (playing ?? left > 0);
    const tick = (now: number) => {
      const elapsed = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (running()) {
        clock.current += elapsed;
        left -= elapsed;
      }
      const moving = paint(elapsed / 0.16);
      frame = visible && (moving || running()) ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (frame !== 0 || !visible) return;
      if (still) {
        paint(1);
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const run = () => {
      left = RUN_FOR;
      wake();
    };

    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      if (visible) run();
    });
    const resized = new ResizeObserver(() => {
      layout();
      wake();
    });
    const onMove = (event: globalThis.PointerEvent) => {
      const box = surface.getBoundingClientRect();
      pointer = {
        x: (event.clientX - box.left) / pitch - 0.5,
        y: (event.clientY - box.top) / pitch - 0.5,
      };
      wake();
    };
    const onLeave = () => {
      pointer = undefined;
      wake();
    };
    // A board inside a link moves while the whole link is hovered or focused.
    const host = element.closest("a") ?? element;
    let cancelled = false;
    void document.fonts.load(FACE.replace("{size}", "20")).then(() => {
      if (cancelled) return;
      resized.observe(element);
      seen.observe(element);
    });
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerleave", onLeave);
    host.addEventListener("pointerenter", run);
    host.addEventListener("focusin", run);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerleave", onLeave);
      host.removeEventListener("pointerenter", run);
      host.removeEventListener("focusin", run);
    };
  }, [film, text, pitch, on, off, playing]);

  return (
    <div
      ref={holder}
      className={className}
      {...(label === undefined ? { "aria-hidden": true } : { role: "img", "aria-label": label })}
    >
      <canvas ref={canvas} />
    </div>
  );
}
