import { round } from "../../lib/seeded";

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Route {
  readonly path: string;
  readonly terminal: Point;
  readonly stops: ReadonlyArray<Point>;
}

export const MAP = { width: 1440, height: 760 } as const;

const TERMINAL = { left: 70, right: 1370 } as const;
const ROWS = { top: 72, bottom: 690 } as const;
/** Where the lines run side by side, through the interchange. */
const TRUNK = { left: 530, right: 910, gap: 21 } as const;
const CORNER = 34;

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

const towards = (from: Point, to: Point, by: number): Point => {
  const share = by / (distance(from, to) || 1);
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
};

/** An SVG path through `points` with every corner rounded. */
export const roundedPath = (points: ReadonlyArray<Point>, radius = CORNER): string =>
  points
    .map((point, index) => {
      const before = points[index - 1];
      const after = points[index + 1];
      if (!before) return `M${round(point.x)} ${round(point.y)}`;
      if (!after) return `L${round(point.x)} ${round(point.y)}`;
      const cut = Math.min(radius, distance(before, point) / 2, distance(point, after) / 2);
      const enter = towards(point, before, cut);
      const leave = towards(point, after, cut);
      return `L${round(enter.x)} ${round(enter.y)}Q${round(point.x)} ${round(point.y)} ${round(leave.x)} ${round(leave.y)}`;
    })
    .join("");

/** The point `travelled` units along a polyline, clamped to its ends. */
export const pointAt = (points: ReadonlyArray<Point>, travelled: number): Point => {
  let left = travelled;
  for (let index = 1; index < points.length; index++) {
    const from = points[index - 1];
    const to = points[index];
    if (!from || !to) break;
    const length = distance(from, to);
    if (left <= length) return towards(from, to, Math.max(left, 0));
    left -= length;
  }
  return points.at(-1) ?? { x: 0, y: 0 };
};

const lengthOf = (points: ReadonlyArray<Point>) =>
  points.reduce((sum, point, index) => sum + distance(points[index - 1] ?? point, point), 0);

const spread = (count: number, index: number, from: number, to: number) =>
  count > 1 ? from + ((to - from) * index) / (count - 1) : (from + to) / 2;

/** Vertical position of line `index` where all the lines run together. */
export const laneY = (count: number, index: number) =>
  (ROWS.top + ROWS.bottom) / 2 + (index - (count - 1) / 2) * TRUNK.gap;

/**
 * Line `index` of `count`: from its left terminal, at 45° into its lane through the
 * interchange, and out to a right-hand row. Neighbours swap rows on the way out, so the
 * lines cross as they do on a real map. Any number of categories gets a route.
 */
export const routeOf = (count: number, index: number, stopCount: number): Route => {
  const swapped = index % 2 === 0 ? Math.min(index + 1, count - 1) : index - 1;
  const lane = laneY(count, index);
  const inY = spread(count, index, ROWS.top, ROWS.bottom);
  const outY = spread(count, swapped, ROWS.top, ROWS.bottom);
  const arrival = [
    { x: TERMINAL.left, y: inY },
    { x: TRUNK.left - Math.abs(inY - lane), y: inY },
    { x: TRUNK.left, y: lane },
  ];
  const departure = [
    { x: TRUNK.right, y: lane },
    { x: TRUNK.right + Math.abs(outY - lane), y: outY },
    { x: TERMINAL.right, y: outY },
  ];
  const before = Math.floor(stopCount / 2);
  const after = stopCount - before;
  // The terminal's name plate covers the first stretch of the line.
  const plate = 210;
  const inLength = lengthOf(arrival);
  const outLength = lengthOf(departure);
  return {
    path: roundedPath([...arrival, ...departure]),
    terminal: { x: TERMINAL.left, y: inY },
    stops: [
      ...Array.from({ length: before }, (_, stop) =>
        pointAt(arrival, plate + ((inLength - plate) * (stop + 0.5)) / before),
      ),
      ...Array.from({ length: after }, (_, stop) =>
        pointAt(departure, (outLength * (stop + 1)) / after),
      ),
    ].map(({ x, y }) => ({ x: round(x), y: round(y) })),
  };
};
