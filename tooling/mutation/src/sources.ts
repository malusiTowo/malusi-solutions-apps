import { escape } from "minimatch";
import type { MutationTarget } from "./targets";

const EXCLUDED_SUFFIXES = [".test.ts", ".d.ts", ".gen.ts"] as const;

/**
 * Whether a package-relative POSIX path is production source Stryker should mutate.
 * Test files (including `*.fuzz.test.ts`), declarations and generated files are not.
 * Dot-segments are excluded because Stryker matches `mutate` with hidden files off,
 * so such a file would be silently skipped rather than mutated.
 */
export function isProductionSource(packagePath: string): boolean {
  const segments = packagePath.split("/");
  return (
    segments[0] === "src" &&
    segments.length > 1 &&
    segments.every((segment) => segment.length > 0 && !segment.startsWith(".")) &&
    packagePath.endsWith(".ts") &&
    !EXCLUDED_SUFFIXES.some((suffix) => packagePath.endsWith(suffix))
  );
}

/**
 * Groups repo-relative POSIX paths by target and keeps only each target's production
 * sources, as package-relative paths. Every target gets an entry, possibly empty, so
 * callers can report "nothing to mutate" per package.
 */
export function selectSources(
  repoPaths: readonly string[],
  targets: readonly MutationTarget[],
): Map<MutationTarget, readonly string[]> {
  const selected = new Map<MutationTarget, readonly string[]>();
  for (const target of targets) {
    const prefix = `${target.dir}/`;
    const files = repoPaths
      .filter((path) => path.startsWith(prefix))
      .map((path) => path.slice(prefix.length))
      .filter(isProductionSource);
    selected.set(target, [...new Set(files)].toSorted());
  }
  return selected;
}

/** Whether any repo-relative path is, or is inside, one of the harness paths. */
export function touchesHarness(repoPaths: readonly string[], harness: readonly string[]): boolean {
  return repoPaths.some((path) =>
    harness.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry)),
  );
}

/**
 * Turns a literal file path into a `mutate` pattern that matches only that file.
 * Stryker treats `mutate` entries as minimatch globs, so a path containing glob
 * syntax (`[`, `{`, `*`, …) would otherwise match other files or none at all.
 */
export function toMutatePattern(packagePath: string): string {
  return escape(packagePath, { magicalBraces: true });
}

/** Splits `git … -z` output, which is how paths with spaces or unicode survive intact. */
export function parseNulSeparated(output: string): string[] {
  return output.split("\0").filter((entry) => entry.length > 0);
}
