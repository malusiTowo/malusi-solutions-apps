export type ToyKind = "arch" | "circle" | "half" | "pill" | "plus" | "ring" | "square" | "triangle";

export interface Toy {
  readonly id: string;
  readonly kind: ToyKind;
  /** Bounding size, in the pit's own unit. The drawing uses 100 of its units to one. */
  readonly w: number;
  readonly h: number;
}

export const toys: readonly Toy[] = [
  { id: "arch", kind: "arch", w: 1.7, h: 1.15 },
  { id: "ball", kind: "circle", w: 1.2, h: 1.2 },
  { id: "switch", kind: "pill", w: 2, h: 0.72 },
  { id: "tile", kind: "square", w: 1.05, h: 1.05 },
  { id: "dome", kind: "half", w: 1.6, h: 0.8 },
  { id: "plus", kind: "plus", w: 1.2, h: 1.2 },
  { id: "roof", kind: "triangle", w: 1.3, h: 1.12 },
  { id: "ring", kind: "ring", w: 1.1, h: 1.1 },
  { id: "capsule", kind: "pill", w: 1.5, h: 0.55 },
];
