import type { Pose } from "./pit";

/** What the page asks the worker for, and what it gets back. */
export interface DropRequest {
  readonly count: number;
  readonly width: number;
  readonly height: number;
}

export interface Drop {
  /** Pixels per toy unit. */
  readonly unit: number;
  /** Every toy's place, once per `KEY_MS`, from above the box until all lie still. */
  readonly keys: readonly (readonly Pose[])[];
}

export const FRAME_MS = 1000 / 60;
/** Recorded positions are joined up smoothly, so every second frame is enough. */
export const FRAMES_PER_KEY = 2;
export const KEY_MS = FRAME_MS * FRAMES_PER_KEY;
