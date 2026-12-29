import { type Drop, KEY_MS } from "./drop";
import type { Pit, Pose } from "./pit";
import type { Toy } from "./toys";

export interface Scene {
  readonly play: () => void;
  readonly pause: () => void;
  readonly grab: (index: number, x: number, y: number) => void;
  readonly drag: (x: number, y: number) => void;
  readonly release: () => void;
  readonly destroy: () => void;
}

const transformOf = ({ x, y, angle }: Pose) => `translate(${x}px, ${y}px) rotate(${angle}rad)`;

/**
 * Plays a recorded drop as an ordinary browser animation, which costs the page
 * nothing. Physics load when the first toy is picked up, and run only while something
 * is moving.
 */
export const createScene = (
  nodes: readonly SVGElement[],
  toys: readonly Toy[],
  { unit, keys }: Drop,
  size: { readonly width: number; readonly height: number },
): Scene => {
  let pit: Pit | undefined;
  let loading: Promise<Pit> | undefined;
  let holding: { index: number; from: [number, number]; to: [number, number] } | undefined;
  let playing = false;
  let destroyed = false;
  let frame = 0;
  let last = 0;

  const place = (poses: readonly Pose[]) => {
    for (const [index, pose] of poses.entries()) {
      const node = nodes[index];
      if (node !== undefined) node.style.transform = transformOf(pose);
    }
  };

  const drop = toys.flatMap((toy, index) => {
    const node = nodes[index];
    const path = keys.flatMap((poses) => poses[index] ?? []);
    if (node === undefined || path[0] === undefined) return [];
    const { origin } = path[0];
    node.style.width = `${toy.w * unit}px`;
    node.style.transformOrigin = `${origin.x}px ${origin.y}px`;
    node.style.visibility = "visible";
    const animation = node.animate(
      path.map((pose) => ({ transform: transformOf(pose) })),
      { duration: (keys.length - 1) * KEY_MS },
    );
    animation.pause();
    return [animation];
  });
  place(keys.at(-1) ?? []);

  const tick = (now: number) => {
    if (pit === undefined) return;
    pit.advance(now - last);
    last = now;
    place(pit.poses());
    frame = pit.settled() ? 0 : requestAnimationFrame(tick);
  };
  const run = () => {
    if (frame !== 0 || !playing || pit === undefined || pit.settled()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  /** Swap the recording for live physics, from wherever the toys have got to. */
  const goLive = async (): Promise<Pit> => {
    const { createPit } = await import("./pit");
    const falling = drop.find(({ playState }) => playState !== "finished");
    const reached =
      falling === undefined ? -1 : Math.round(Number(falling.currentTime ?? 0) / KEY_MS);
    const live = createPit(toys, size.width, size.height, keys.at(reached));
    for (const animation of drop.splice(0)) animation.cancel();
    place(live.poses());
    return live;
  };

  return {
    play: () => {
      playing = true;
      for (const animation of drop) if (animation.playState === "paused") animation.play();
      run();
    },
    pause: () => {
      playing = false;
      for (const animation of drop) if (animation.playState === "running") animation.pause();
      cancelAnimationFrame(frame);
      frame = 0;
    },
    grab: (index, x, y) => {
      holding = { index, from: [x, y], to: [x, y] };
      loading ??= goLive();
      loading.then(
        (live) => {
          if (destroyed) return live.destroy();
          pit = live;
          // Let go before the physics arrived, so there is nothing to hold.
          if (holding === undefined) return run();
          live.grab(holding.index, ...holding.from);
          live.drag(...holding.to);
          run();
        },
        () => {
          loading = undefined;
        },
      );
    },
    drag: (x, y) => {
      if (holding === undefined) return;
      holding.to = [x, y];
      pit?.drag(x, y);
    },
    release: () => {
      holding = undefined;
      pit?.release();
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(frame);
      for (const animation of drop) animation.cancel();
      for (const node of nodes) node.style.visibility = "";
      pit?.destroy();
    },
  };
};
