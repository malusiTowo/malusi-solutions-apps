"use client";

import type { Body, Constraint } from "matter-js";
import { type PointerEvent, type ReactNode, useEffect, useRef } from "react";
import styles from "./playset.module.css";

type Kind = "circle" | "square" | "pill" | "half" | "triangle" | "arch" | "plus" | "ring";

interface Toy {
  readonly kind: Kind;
  /** Bounding size, as a share of the pit's own unit. */
  readonly w: number;
  readonly h: number;
  readonly art: ReactNode;
}

const GREEN = "#0a7f42";
const ORANGE = "#ff7b33";
const YELLOW = "#ffd84a";
const VIOLET = "#6a35e0";
const INK = "#28104f";

/** Drawn in a box of 100 units to 1, so the art and the body share one shape. */
const toys: readonly Toy[] = [
  {
    kind: "arch",
    w: 1.7,
    h: 1.15,
    art: <path d="M0 115V85a85 85 0 0 1 170 0v30h-50V85a35 35 0 0 0-70 0v30z" fill={GREEN} />,
  },
  {
    kind: "circle",
    w: 1.2,
    h: 1.2,
    art: (
      <>
        <circle cx="60" cy="60" r="60" fill={ORANGE} />
        <path d="M60 0a60 60 0 0 1 0 120z" fill={INK} />
      </>
    ),
  },
  {
    kind: "pill",
    w: 2,
    h: 0.72,
    art: (
      <>
        <rect width="200" height="72" rx="36" fill={VIOLET} />
        <circle cx="164" cy="36" r="24" fill={YELLOW} />
      </>
    ),
  },
  {
    kind: "square",
    w: 1.05,
    h: 1.05,
    art: (
      <>
        <rect width="105" height="105" rx="16" fill={YELLOW} />
        <circle cx="52.5" cy="52.5" r="26" fill={GREEN} />
      </>
    ),
  },
  {
    kind: "half",
    w: 1.6,
    h: 0.8,
    art: <path d="M0 80a80 80 0 0 1 160 0z" fill={INK} />,
  },
  {
    kind: "plus",
    w: 1.2,
    h: 1.2,
    art: (
      <path
        d="M40 8a8 8 0 0 1 8-8h24a8 8 0 0 1 8 8v32h32a8 8 0 0 1 8 8v24a8 8 0 0 1-8 8H80v32a8 8 0 0 1-8 8H48a8 8 0 0 1-8-8V80H8a8 8 0 0 1-8-8V48a8 8 0 0 1 8-8h32z"
        fill="#fff"
      />
    ),
  },
  {
    kind: "triangle",
    w: 1.3,
    h: 1.12,
    art: <path d="M65 0 130 112H0z" fill={ORANGE} />,
  },
  {
    kind: "ring",
    w: 1.1,
    h: 1.1,
    art: <circle cx="55" cy="55" r="40" fill="none" stroke={VIOLET} strokeWidth="30" />,
  },
  {
    kind: "pill",
    w: 1.5,
    h: 0.55,
    art: (
      <>
        <rect width="150" height="55" rx="27.5" fill={GREEN} />
        <path d="M75 0h47.500a27.500 27.500 0 0 1 0 55H75z" fill="#fff" />
      </>
    ),
  },
];

const semicircle = (radius: number) =>
  Array.from({ length: 13 }, (_, index) => {
    const angle = Math.PI + (Math.PI * index) / 12;
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
  });

const buildBody = (
  Matter: typeof import("matter-js"),
  toy: Toy,
  x: number,
  y: number,
  u: number,
) => {
  const { Bodies, Body: Bodied } = Matter;
  const w = toy.w * u;
  const h = toy.h * u;
  const options = { restitution: 0.25, friction: 0.5, frictionAir: 0.012 };
  switch (toy.kind) {
    case "circle":
    case "ring":
      return Bodies.circle(x, y, w / 2, options);
    case "half":
      return Bodies.fromVertices(x, y, [semicircle(w / 2)], options);
    case "triangle":
      return Bodies.fromVertices(
        x,
        y,
        [
          [
            { x: 0, y: -h / 2 },
            { x: w / 2, y: h / 2 },
            { x: -w / 2, y: h / 2 },
          ],
        ],
        options,
      );
    case "arch": {
      const leg = 0.5 * u;
      return Bodied.create({
        ...options,
        parts: [
          Bodies.rectangle(x - w / 2 + leg / 2, y + h * 0.2, leg, h * 0.6),
          Bodies.rectangle(x + w / 2 - leg / 2, y + h * 0.2, leg, h * 0.6),
          Bodies.trapezoid(x, y - h * 0.26, w, h * 0.48, 0.55),
        ],
      });
    }
    case "plus":
      return Bodied.create({
        ...options,
        parts: [Bodies.rectangle(x, y, w, h / 3), Bodies.rectangle(x, y, w / 3, h)],
      });
    default:
      return Bodies.rectangle(x, y, w, h, {
        ...options,
        chamfer: { radius: toy.kind === "pill" ? h / 2 - 0.5 : 0.16 * u },
      });
  }
};

/**
 * Toy blocks to pick up and throw. Decoration only, so it is hidden from assistive
 * technology and nothing on the page depends on it.
 */
export function ToyPit({
  count = toys.length,
  className,
}: {
  count?: number;
  className?: string | undefined;
}) {
  const pit = useRef<HTMLDivElement>(null);
  const grab = useRef<{
    down: (index: number, x: number, y: number) => void;
    move: (x: number, y: number) => void;
    up: () => void;
  } | null>(null);

  useEffect(() => {
    const element = pit.current;
    if (element === null) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stop = () => {};
    let cancelled = false;
    let width = 0;

    const start = async () => {
      const { default: Matter } = await import("matter-js");
      if (cancelled) return;
      stop();
      const { Bodies, Composite, Constraint: Link, Engine, Sleeping } = Matter;
      const height = element.clientHeight;
      width = element.clientWidth;
      const unit = Math.sqrt(width * height) / (count > 6 ? 5.1 : 4.4);
      const engine = Engine.create({ enableSleeping: true });
      const wall = { isStatic: true, friction: 0.6 };
      Composite.add(engine.world, [
        Bodies.rectangle(width / 2, height + 100, width * 3, 200, wall),
        Bodies.rectangle(-100, height / 2 - 1000, 200, height + 4000, wall),
        Bodies.rectangle(width + 100, height / 2 - 1000, 200, height + 4000, wall),
      ]);

      const nodes = [...element.children] as HTMLElement[];
      const pieces = toys.slice(0, count).map((toy, index) => {
        const x = width * (0.22 + 0.56 * ((index * 0.382) % 1));
        const body = buildBody(Matter, toy, x, -unit * (0.4 + index * 1.05), unit);
        // The art is placed by its corner; the body turns about its centre of mass.
        const origin = {
          x: body.position.x - body.bounds.min.x,
          y: body.position.y - body.bounds.min.y,
        };
        Matter.Body.setAngle(body, ((index % 5) - 2) * 0.35);
        Composite.add(engine.world, body);
        const node = nodes[index];
        if (node !== undefined) {
          node.style.width = `${toy.w * unit}px`;
          node.style.transformOrigin = `${origin.x}px ${origin.y}px`;
        }
        return { body, origin, node };
      });
      const draw = () => {
        for (const { body, origin, node } of pieces) {
          if (node === undefined) continue;
          node.style.transform = `translate(${body.position.x - origin.x}px, ${body.position.y - origin.y}px) rotate(${body.angle}rad)`;
          node.style.visibility = "visible";
        }
      };

      let held: { link: Constraint; body: Body } | undefined;
      let frame = 0;
      let last = 0;
      const tick = (now: number) => {
        const elapsed = Math.min(now - last, 50);
        last = now;
        for (let spent = 0; spent < elapsed; spent += 1000 / 120) Engine.update(engine, 1000 / 120);
        draw();
        frame =
          pieces.every(({ body }) => body.isSleeping) && held === undefined
            ? 0
            : requestAnimationFrame(tick);
      };
      const wake = () => {
        if (frame !== 0) return;
        last = performance.now();
        frame = requestAnimationFrame(tick);
      };

      grab.current = {
        down: (index, x, y) => {
          const body = pieces[index]?.body;
          if (body === undefined) return;
          for (const piece of pieces) Sleeping.set(piece.body, false);
          const link = Link.create({
            pointA: { x, y },
            bodyB: body,
            pointB: { x: x - body.position.x, y: y - body.position.y },
            length: 0,
            stiffness: 0.12,
            damping: 0.08,
          });
          Composite.add(engine.world, link);
          held = { link, body };
          wake();
        },
        move: (x, y) => {
          if (held === undefined) return;
          held.link.pointA = {
            x: Math.min(Math.max(x, 0), width),
            y: Math.min(Math.max(y, 0), height),
          };
          Sleeping.set(held.body, false);
        },
        up: () => {
          if (held === undefined) return;
          Composite.remove(engine.world, held.link);
          held = undefined;
        },
      };

      if (still) {
        for (let step = 0; step < 900; step += 1) Engine.update(engine, 1000 / 120);
        draw();
      }
      const seen = new IntersectionObserver(([entry]) => {
        if (entry?.isIntersecting) return still ? undefined : wake();
        cancelAnimationFrame(frame);
        frame = 0;
      });
      seen.observe(element);
      stop = () => {
        seen.disconnect();
        cancelAnimationFrame(frame);
        Engine.clear(engine);
        grab.current = null;
      };
    };

    // Height alone changes when a phone's address bar hides; only width restarts it.
    // Leaving the page collapses the pit to nothing, which can't hold any blocks.
    const resized = new ResizeObserver(() => {
      if (element.clientWidth !== 0 && element.clientWidth !== width) void start();
    });
    resized.observe(element);
    return () => {
      cancelled = true;
      resized.disconnect();
      stop();
    };
  }, [count]);

  const at = (event: PointerEvent) => {
    const box = pit.current?.getBoundingClientRect();
    return [event.clientX - (box?.left ?? 0), event.clientY - (box?.top ?? 0)] as const;
  };

  return (
    <div
      ref={pit}
      className={`${styles.pit} ${className ?? ""}`}
      aria-hidden
      data-section="Toy blocks"
    >
      {toys.slice(0, count).map((toy, index) => (
        <svg
          key={index}
          viewBox={`0 0 ${toy.w * 100} ${toy.h * 100}`}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            grab.current?.down(index, ...at(event));
          }}
          onPointerMove={(event) => grab.current?.move(...at(event))}
          onPointerUp={() => grab.current?.up()}
          onPointerCancel={() => grab.current?.up()}
        >
          {toy.art}
        </svg>
      ))}
    </div>
  );
}
