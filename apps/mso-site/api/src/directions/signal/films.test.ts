import { describe, expect, it } from "vitest";
import { blankFrame, drawFilm, type Film } from "./films";

const films: readonly Film[] = [
  "ai-automation",
  "mobile-apps",
  "web-apps",
  "bespoke-systems",
  "ramp",
  "rings",
  "waves",
  "arrows",
];

const render = (film: Film, seconds: number) => {
  const frame = blankFrame(40, 20);
  drawFilm(film, frame, { x: 0, y: 0, w: 40, h: 20 }, seconds);
  return frame.dots;
};

describe("dot board films", () => {
  it.each(films)("%s always shows something, and never a full board", (film) => {
    for (const seconds of [0.9, 2, 3.1, 4]) {
      const lit = render(film, seconds).reduce((sum, dot) => sum + dot, 0);
      expect(lit).toBeGreaterThan(10);
      expect(lit).toBeLessThan(800);
    }
  });

  it.each(films)("%s draws the same frame for the same moment", (film) => {
    expect(render(film, 2.5)).toEqual(render(film, 2.5));
  });

  it.each(films)("%s never reaches the words beside it", (film) => {
    for (let seconds = 0; seconds < 6; seconds += 0.1) {
      const frame = blankFrame(60, 24);
      drawFilm(film, frame, { x: 20, y: 2, w: 38, h: 20 }, seconds);
      const outside = [...frame.dots].filter((dot, index) => {
        const col = index % 60;
        const row = Math.floor(index / 60);
        return dot === 1 && (col < 20 || col >= 58 || row < 2 || row >= 22);
      });
      expect(outside).toHaveLength(0);
    }
  });

  it("stays inside a board smaller than the picture", () => {
    for (const film of films) {
      const frame = blankFrame(6, 5);
      expect(() => drawFilm(film, frame, { x: 0, y: 0, w: 6, h: 5 }, 1)).not.toThrow();
      expect(frame.dots).toHaveLength(30);
    }
  });
});
