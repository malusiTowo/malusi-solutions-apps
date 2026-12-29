import Matter, { type Body, type Constraint } from "matter-js";
import type { Toy } from "./toys";

/**
 * The physics of the toy pit, with no DOM: sizes and pointer positions in, positions
 * out. Loaded on demand, because the library is only decoration.
 */
const { Bodies, Body: Bodied, Composite, Constraint: Link, Engine, Sleeping } = Matter;

const STEP_MS = 1000 / 120;
/** After a stall, catch up this much and let the rest go. */
const MAX_CATCH_UP_MS = 50;

export interface Pose {
  /** Where the toy's top left corner sits before it is turned. */
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  /** The point it turns about, from that corner. */
  readonly origin: { readonly x: number; readonly y: number };
}

export interface Pit {
  /** Pixels per toy unit. */
  readonly unit: number;
  readonly poses: () => readonly Pose[];
  readonly advance: (elapsedMs: number) => void;
  /** True once every toy has come to rest and nobody is holding one. */
  readonly settled: () => boolean;
  readonly grab: (index: number, x: number, y: number) => void;
  readonly drag: (x: number, y: number) => void;
  readonly release: () => void;
  readonly destroy: () => void;
}

const semicircle = (radius: number) =>
  Array.from({ length: 13 }, (_, index) => {
    const angle = Math.PI + (Math.PI * index) / 12;
    return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
  });

const buildBody = (toy: Toy, x: number, y: number, unit: number): Body => {
  const w = toy.w * unit;
  const h = toy.h * unit;
  const options = { restitution: 0.25, friction: 0.5, frictionAir: 0.012 };
  switch (toy.kind) {
    case "circle":
    case "ring":
      return Bodies.circle(x, y, w / 2, options);
    case "half":
      return Bodies.fromVertices(x, y, [semicircle(w / 2)], options);
    case "triangle": {
      const corners = [
        { x: 0, y: -h / 2 },
        { x: w / 2, y: h / 2 },
        { x: -w / 2, y: h / 2 },
      ];
      return Bodies.fromVertices(x, y, [corners], options);
    }
    case "arch": {
      const leg = 0.5 * unit;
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
    case "pill":
      return Bodies.rectangle(x, y, w, h, { ...options, chamfer: { radius: h / 2 - 0.5 } });
    case "square":
      return Bodies.rectangle(x, y, w, h, { ...options, chamfer: { radius: 0.16 * unit } });
  }
};

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/**
 * A pit of the given size, with the toys lying at `start` or, without one, above the
 * box and ready to fall in.
 */
export const createPit = (
  toys: readonly Toy[],
  width: number,
  height: number,
  start?: readonly Pose[],
): Pit => {
  const unit = Math.sqrt(width * height) / (toys.length > 6 ? 5.1 : 4.4);
  const engine = Engine.create({ enableSleeping: true });
  const wall = { isStatic: true, friction: 0.6 };
  Composite.add(engine.world, [
    Bodies.rectangle(width / 2, height + 100, width * 3, 200, wall),
    Bodies.rectangle(-100, height / 2 - 1000, 200, height + 4000, wall),
    Bodies.rectangle(width + 100, height / 2 - 1000, 200, height + 4000, wall),
  ]);

  const pieces = toys.map((toy, index) => {
    const x = width * (0.22 + 0.56 * ((index * 0.382) % 1));
    const body = buildBody(toy, x, -unit * (0.4 + index * 1.05), unit);
    // The art is placed by its corner; the body turns about its centre of mass.
    const origin = {
      x: body.position.x - body.bounds.min.x,
      y: body.position.y - body.bounds.min.y,
    };
    const pose = start?.[index];
    Bodied.setAngle(body, pose?.angle ?? ((index % 5) - 2) * 0.35);
    if (pose !== undefined) {
      Bodied.setPosition(body, { x: pose.x + origin.x, y: pose.y + origin.y });
    }
    Composite.add(engine.world, body);
    return { body, origin };
  });

  let held: { link: Constraint; body: Body } | undefined;
  const release = () => {
    if (held !== undefined) Composite.remove(engine.world, held.link);
    held = undefined;
  };

  return {
    unit,
    poses: () =>
      pieces.map(({ body, origin }) => ({
        x: body.position.x - origin.x,
        y: body.position.y - origin.y,
        angle: body.angle,
        origin,
      })),
    advance: (elapsedMs) => {
      const target = Math.min(elapsedMs, MAX_CATCH_UP_MS);
      for (let spent = 0; spent < target; spent += STEP_MS) Engine.update(engine, STEP_MS);
    },
    settled: () => held === undefined && pieces.every(({ body }) => body.isSleeping),
    grab: (index, x, y) => {
      const body = pieces[index]?.body;
      if (body === undefined) return;
      release();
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
    },
    drag: (x, y) => {
      if (held === undefined) return;
      held.link.pointA = { x: clamp(x, width), y: clamp(y, height) };
      Sleeping.set(held.body, false);
    },
    release,
    destroy: () => {
      release();
      Composite.clear(engine.world, false);
      Engine.clear(engine);
    },
  };
};
