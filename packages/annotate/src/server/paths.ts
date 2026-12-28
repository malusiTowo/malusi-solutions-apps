import { existsSync, statSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { Data, Effect } from "effect";

export class PathEscapeError extends Data.TaggedError("PathEscapeError")<{
  readonly message: string;
}> {}

export class ProductDirNotFoundError extends Data.TaggedError("ProductDirNotFoundError")<{
  readonly message: string;
}> {}

export const PROTOTYPE_DIR_NAME = ".prototype";
export const ANNOTATIONS_FILE_NAME = "annotations.json";
export const SCREENSHOTS_DIR_NAME = "screenshots";

/** True when `candidate` is `root` itself or lexically inside it. */
export function isInside(root: string, candidate: string): boolean {
  const rel = relative(resolve(root), resolve(candidate));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel) && rel.split(sep)[0] !== "..");
}

/**
 * Resolve `segments` under `root`, failing if the result would land outside it. Every
 * path the store touches goes through here, so a crafted id or file name cannot reach
 * anything but `.prototype/`.
 */
export function resolveInside(
  root: string,
  ...segments: ReadonlyArray<string>
): Effect.Effect<string, PathEscapeError> {
  return Effect.suspend(() => {
    const base = resolve(root);
    for (const segment of segments) {
      if (segment.includes("\0")) {
        return Effect.fail(new PathEscapeError({ message: "path contains a NUL byte" }));
      }
    }
    const target = resolve(base, ...segments);
    return target !== base && isInside(base, target)
      ? Effect.succeed(target)
      : Effect.fail(new PathEscapeError({ message: `refusing to touch a path outside ${base}` }));
  });
}

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * Find `apps/<product>` from the dev server's working directory. `next dev` runs in
 * `apps/<product>/api`, but this also works from the repo root or anywhere below the
 * product, and refuses to guess when neither is true — so a misconfigured cwd can never
 * make the store write somewhere unexpected.
 */
export function locateProductDir(
  product: string,
  cwd: string,
): Effect.Effect<string, ProductDirNotFoundError> {
  return Effect.suspend(() => {
    let current = resolve(cwd);
    for (let depth = 0; depth < 8; depth++) {
      if (basename(current) === product && basename(dirname(current)) === "apps") {
        return Effect.succeed(current);
      }
      const candidate = join(current, "apps", product);
      if (existsSync(join(current, "pnpm-workspace.yaml")) && isDirectory(candidate)) {
        return Effect.succeed(candidate);
      }
      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }
    return Effect.fail(
      new ProductDirNotFoundError({
        message: `could not find apps/${product} from ${cwd}; pass prototypeDir explicitly`,
      }),
    );
  });
}
