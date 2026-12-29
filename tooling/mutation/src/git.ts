import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { parseNulSeparated } from "./sources";

const execFileAsync = promisify(execFile);

// Large enough for a repo-wide listing; git output past it would be truncated.
const MAX_BUFFER = 64 * 1024 * 1024;

async function git(repoRoot: string, args: readonly string[]): Promise<string[]> {
  const { stdout } = await execFileAsync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: MAX_BUFFER,
  });
  return parseNulSeparated(stdout);
}

/**
 * Files added, modified, renamed or copied on HEAD since it diverged from `base`
 * (three-dot diff), as repo-relative POSIX paths. Deleted files are left out because
 * there is nothing left to mutate.
 */
export function changedFiles(repoRoot: string, base: string): Promise<string[]> {
  if (base.length === 0 || base.startsWith("-")) {
    throw new Error(`Invalid base revision: ${JSON.stringify(base)}`);
  }
  return git(repoRoot, [
    "diff",
    "--name-only",
    "-z",
    "--diff-filter=d",
    "--end-of-options",
    `${base}...HEAD`,
    "--",
  ]);
}

/** Tracked and untracked-but-not-ignored files under `dirs`, as repo-relative POSIX paths. */
export function listFiles(repoRoot: string, dirs: readonly string[]): Promise<string[]> {
  return git(repoRoot, [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--",
    ...dirs,
  ]);
}
