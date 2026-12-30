import { statSync } from "node:fs";
import { join } from "node:path";
import type { Image } from "@malusi-site/core/content";

/** Next resizes pictures on request, and a file larger than this makes that slow or fail. */
const MAX_BYTES = 10 * 1024 * 1024;

const problemWith = (src: string, publicDir: string): string | undefined => {
  const file = statSync(join(publicDir, src), { throwIfNoEntry: false });
  if (!file?.isFile()) return `${src} is not in public/`;
  if (file.size === 0) return `${src} is empty`;
  if (file.size > MAX_BYTES) return `${src} is over ${MAX_BYTES / 1024 / 1024} MB`;
  return undefined;
};

/** Stops the build when the content names a picture that cannot be served. */
export const assertPictureFiles = (images: ReadonlyArray<Image>, publicDir: string): void => {
  const problems = images.flatMap((image) => {
    const problem = image.kind === "asset" ? problemWith(image.src, publicDir) : undefined;
    return problem === undefined ? [] : [`  - ${problem}`];
  });
  if (problems.length > 0) throw new Error(`Invalid site pictures:\n${problems.join("\n")}`);
};
