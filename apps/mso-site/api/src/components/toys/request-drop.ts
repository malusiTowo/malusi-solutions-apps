import type { Drop, DropRequest } from "./drop";

// Apart from `drop.ts`, which the worker imports: a module that both starts the worker
// and is part of it makes the build hang.

/** Have the drop worked out in a worker, so the page can start up undisturbed. */
export const requestDrop = (request: DropRequest): Promise<Drop> =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./drop.worker.ts", import.meta.url), { type: "module" });
    worker.addEventListener("message", ({ data }: MessageEvent<Drop>) => {
      resolve(data);
      worker.terminate();
    });
    worker.addEventListener("error", () => {
      reject(new Error("The toy drop could not be worked out"));
      worker.terminate();
    });
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- Workers take none.
    worker.postMessage(request);
  });
