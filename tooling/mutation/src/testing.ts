import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

interface FileMatcher {
  matches(fileName: string): boolean;
}

interface FileMatcherModule {
  readonly FileMatcher: new (pattern: string, allowHiddenFiles: boolean) => FileMatcher;
}

const require = createRequire(import.meta.url);
const coreDir = path.dirname(require.resolve("@stryker-mutator/core/package.json"));

// Not in the package's `exports`, so it is loaded by path. This is the exact class
// Stryker's ProjectReader uses to match `mutate` entries against project files.
const { FileMatcher } = (await import(
  pathToFileURL(path.join(coreDir, "dist/src/config/file-matcher.js")).href
)) as FileMatcherModule;

/** Whether Stryker would select `file` for the `mutate` entry `pattern`. */
export function strykerMatches(pattern: string, file: string): boolean {
  // ProjectReader matches mutate patterns with hidden files disallowed.
  return new FileMatcher(pattern, false).matches(file);
}
