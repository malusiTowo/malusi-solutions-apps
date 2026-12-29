import { braceExpand, escape } from "minimatch";
import type { MutationTarget } from "./targets";

const EXCLUDED_SUFFIXES = [".test.ts", ".d.ts", ".gen.ts"] as const;

/**
 * Whether a package-relative POSIX path is production source: TypeScript under
 * `src/` that is not a test (including `*.fuzz.test.ts`), declaration or generated
 * file. Whether Stryker can actually select it is a separate question; see
 * `unaddressableReason`.
 */
export function isProductionSource(packagePath: string): boolean {
  const segments = packagePath.split("/");
  return (
    segments[0] === "src" &&
    segments.length > 1 &&
    segments.every((segment) => segment.length > 0) &&
    packagePath.endsWith(".ts") &&
    !EXCLUDED_SUFFIXES.some((suffix) => packagePath.endsWith(suffix))
  );
}

/**
 * Turns a literal file path into a `mutate` pattern that matches only that file.
 * Stryker treats `mutate` entries as minimatch globs, so a path containing glob
 * syntax (`[`, `*`, `(`, …) would otherwise match other files or none at all.
 * Magic characters are wrapped in character classes (`[*]`) rather than
 * backslash-escaped, because Stryker turns every `\` in a pattern into `/` before
 * matching, which would undo the escape.
 */
export function toMutatePattern(packagePath: string): string {
  return escape(packagePath, { windowsPathsNoEscape: true, magicalBraces: true });
}

/**
 * Why Stryker cannot be made to select exactly this file, or `undefined` if it can.
 * Such files must be reported as not mutated rather than silently dropped.
 */
export function unaddressableReason(packagePath: string): string | undefined {
  if (packagePath.includes("\\")) {
    return "contains a backslash, which Stryker turns into a path separator";
  }
  if (packagePath.split("/").some((segment) => segment.startsWith("."))) {
    return "has a hidden path segment, which Stryker never selects for mutation";
  }
  // Brace expansion is textual and runs before character classes are parsed, so a
  // comma list like `{a,b}` still expands inside `[{]…[}]`. Its only escape is a
  // backslash, which Stryker's path normalisation removes.
  const pattern = toMutatePattern(packagePath);
  const expanded = braceExpand(pattern);
  if (expanded.length !== 1 || expanded[0] !== pattern) {
    return "contains brace syntax that Stryker expands and offers no way to escape";
  }
  return undefined;
}

export interface SourceSelection {
  /** Package-relative production sources Stryker can select exactly. */
  readonly files: readonly string[];
  /** Package-relative production sources Stryker cannot select, with the reason. */
  readonly unaddressable: readonly { readonly file: string; readonly reason: string }[];
}

/**
 * Groups repo-relative POSIX paths by target and keeps only each target's production
 * sources, as package-relative paths. Every target gets an entry, possibly empty, so
 * callers can report "nothing to mutate" per package.
 */
export function selectSources(
  repoPaths: readonly string[],
  targets: readonly MutationTarget[],
): Map<MutationTarget, SourceSelection> {
  const selected = new Map<MutationTarget, SourceSelection>();
  for (const target of targets) {
    const prefix = `${target.dir}/`;
    const sources = [
      ...new Set(
        repoPaths
          .filter((path) => path.startsWith(prefix))
          .map((path) => path.slice(prefix.length))
          .filter(isProductionSource),
      ),
    ].toSorted();
    const files: string[] = [];
    const unaddressable: { file: string; reason: string }[] = [];
    for (const file of sources) {
      const reason = unaddressableReason(file);
      if (reason === undefined) {
        files.push(file);
      } else {
        unaddressable.push({ file, reason });
      }
    }
    selected.set(target, { files, unaddressable });
  }
  return selected;
}

/** Whether any repo-relative path is, or is inside, one of the harness paths. */
export function touchesHarness(repoPaths: readonly string[], harness: readonly string[]): boolean {
  return repoPaths.some((path) =>
    harness.some((entry) => (entry.endsWith("/") ? path.startsWith(entry) : path === entry)),
  );
}

/** Splits `git … -z` output, which is how paths with spaces or unicode survive intact. */
export function parseNulSeparated(output: string): string[] {
  return output.split("\0").filter((entry) => entry.length > 0);
}
