import { ToyArt } from "./toy-art";
import styles from "./toy-pit.module.css";
import { toys } from "./toys";

/** Toy corner, turn in degrees, and the point it turns about, in viewBox units. */
type Rest = readonly [x: number, y: number, angle: number, originX: number, originY: number];

interface Scene {
  readonly height: number;
  readonly unit: number;
  readonly rests: readonly Rest[];
}

const WIDTH = 480;

/** Two piles recorded from the physics in `pit.ts`, so the picture matches the real thing. */
const fullPile: Scene = {
  height: 560,
  unit: 101.7,
  rests: [
    [0, 439.5, 0, 86.4, 58.7],
    [191.1, 438.5, -6.4, 60.6, 61],
    [284.4, 448.5, 36, 101.7, 36.6],
    [121.7, 361.9, 48.1, 53.4, 53.4],
    [216.5, 316.4, 15.4, 81.3, 47],
    [360.1, 327.2, -48.1, 61, 61],
    [-25.9, 323.4, -32, 66.1, 75.9],
    [308.6, 226.8, 58.3, 55.5, 55.9],
    [59.6, 304.7, -22.8, 76.2, 28],
  ],
};

const smallPile: Scene = {
  height: 400,
  unit: 99.6,
  rests: [
    [4.8, 282, 0, 84.6, 57.5],
    [174.4, 280.7, -9.6, 59.3, 59.8],
    [246.9, 282.9, 45.4, 99.6, 35.9],
    [116, 197, 49.4, 52.3, 52.3],
    [215.3, 155, 11.7, 79.7, 46],
    [363.9, 201.2, -44.9, 59.8, 59.8],
  ],
};

/** The pile at rest, for when nothing may move or no script can run. */
export function StillPit({ count }: { count: number }) {
  const { height, unit, rests } = count > smallPile.rests.length ? fullPile : smallPile;
  return (
    <svg
      className={styles.still}
      viewBox={`0 0 ${WIDTH} ${height}`}
      preserveAspectRatio="xMidYMax meet"
    >
      {rests.slice(0, count).map(([x, y, angle, originX, originY], index) => {
        const toy = toys[index];
        return (
          toy !== undefined && (
            <g
              key={toy.id}
              transform={`translate(${x} ${y}) rotate(${angle} ${originX} ${originY}) scale(${unit / 100})`}
            >
              <ToyArt toy={toy} />
            </g>
          )
        );
      })}
    </svg>
  );
}
