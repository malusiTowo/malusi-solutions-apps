import { describe, expect, it } from "vitest";
import { createActor } from "xstate";
import { COLUMNS, fitRow, leftover, letterSpan, patchAt } from "./patchwork";
import { quiltMachine } from "./quilt.machine";

describe("patchwork", () => {
  it("never sews a motif in the colour behind it", () => {
    for (let place = 0; place < 400; place++) {
      const { ground, figure, accent } = patchAt(place, place % 3);
      expect(new Set([ground, figure, accent]).size).toBe(3);
    }
  });

  it("repeats for the same shuffle and changes for the next", () => {
    const quilt = (shuffle: number) =>
      Array.from({ length: 12 }, (_, place) => patchAt(place, shuffle));
    expect(quilt(1)).toEqual(quilt(1));
    expect(quilt(1)).not.toEqual(quilt(2));
  });

  it("fills the full width whatever the pictures", () => {
    for (const ratios of [[1.5], [1.5, 0.67, 0.8], [1.78, 0.8, 1.5], [1, 1, 1, 1, 1]]) {
      const { height, widths } = fitRow(ratios);
      expect(widths.reduce((sum, width) => sum + width, 0)).toBe(COLUMNS);
      expect(widths).toHaveLength(ratios.length);
      expect(height).toBeGreaterThanOrEqual(2);
    }
    expect(fitRow([]).widths).toEqual([]);
  });

  it("finishes a word's last row", () => {
    expect(letterSpan("Malusi")).toBe(2);
    expect(letterSpan("Photography")).toBe(1);
    expect(leftover(6, 2)).toBe(0);
    expect(leftover(4, 2)).toBe(4);
    expect(leftover(11, 1)).toBe(1);
  });
});

describe("quiltMachine", () => {
  it("counts shuffles", () => {
    const actor = createActor(quiltMachine).start();
    actor.send({ type: "RESHUFFLE" });
    actor.send({ type: "RESHUFFLE" });
    expect(actor.getSnapshot().context.shuffle).toBe(2);
  });
});
