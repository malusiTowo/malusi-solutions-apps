import { type Drop, type DropRequest, FRAME_MS, FRAMES_PER_KEY } from "./drop";
import { createPit } from "./pit";
import { toys } from "./toys";

/** Long after any pile has settled. */
const MAX_KEYS = 600;

const recordDrop = ({ count, width, height }: DropRequest): Drop => {
  const pit = createPit(toys.slice(0, count), width, height);
  const keys = [pit.poses()];
  while (!pit.settled() && keys.length < MAX_KEYS) {
    for (let frame = 0; frame < FRAMES_PER_KEY; frame += 1) pit.advance(FRAME_MS);
    keys.push(pit.poses());
  }
  return { unit: pit.unit, keys };
};

self.addEventListener("message", ({ data }: MessageEvent<DropRequest>) => {
  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Workers take none.
  self.postMessage(recordDrop(data));
});
