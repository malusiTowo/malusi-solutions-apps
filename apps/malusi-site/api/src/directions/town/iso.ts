import { round } from "../../lib/seeded";

/** One town unit in drawing units. x runs down to the right, y down to the left, z up. */
export const UNIT = 40;
const COS = Math.cos(Math.PI / 6);
const SIN = 0.5;

export type Spot = readonly [x: number, y: number, z: number];

export const project = ([x, y, z]: Spot) => ({
  x: round((x - y) * COS * UNIT),
  y: round(((x + y) * SIN - z) * UNIT),
});

export const outline = (...spots: ReadonlyArray<Spot>): string =>
  `M${spots
    .map((spot) => {
      const { x, y } = project(spot);
      return `${x} ${y}`;
    })
    .join("L")}Z`;

/** The three sides of a box that can be seen: its top, and the two facing the viewer. */
export const boxSides = ([x, y, z]: Spot, [width, depth, height]: Spot) => {
  const [right, front, top] = [x + width, y + depth, z + height];
  return {
    top: outline([x, y, top], [right, y, top], [right, front, top], [x, front, top]),
    left: outline([x, front, z], [right, front, z], [right, front, top], [x, front, top]),
    right: outline([right, front, z], [right, y, z], [right, y, top], [right, front, top]),
  };
};

/**
 * A transform for drawing flat things on a side of a box. The origin is the side's lower
 * left corner as seen; x runs along the side and y points down, both in town units.
 */
export const onSide = (side: "left" | "right", corner: Spot): string => {
  const { x, y } = project(corner);
  const slope = side === "left" ? SIN : -SIN;
  return `matrix(${round(COS * UNIT)} ${slope * UNIT} 0 ${UNIT} ${x} ${y})`;
};

export const BLOCK = 6;
export const ROAD = 2;
const PITCH = BLOCK + ROAD;

export interface Plan {
  readonly columns: number;
  readonly rows: number;
  /** Size of the whole slab in town units. */
  readonly width: number;
  readonly depth: number;
}

/** A town with room for `count` blocks, wider than it is deep. */
export const planFor = (count: number): Plan => {
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * 1.4)));
  const rows = Math.max(1, Math.ceil(count / columns));
  return {
    columns,
    rows,
    width: columns * PITCH + ROAD,
    depth: rows * PITCH + ROAD,
  };
};

/** The back corner of block `index`. */
export const blockAt = ({ columns }: Plan, index: number) => ({
  x: ROAD + (index % columns) * PITCH,
  y: ROAD + Math.floor(index / columns) * PITCH,
});

/** The drawing's view box, with `head` units of air for the tallest building. */
export const viewBoxFor = ({ width, depth }: Pick<Plan, "width" | "depth">, head: number) => {
  const left = project([0, depth, 0]).x;
  const right = project([width, 0, 0]).x;
  const top = -head * UNIT;
  const bottom = project([width, depth, 0]).y + UNIT * 1.4;
  return `${left - 8} ${top} ${right - left + 16} ${round(bottom - top)}`;
};
