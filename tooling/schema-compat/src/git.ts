import { execFile } from "node:child_process";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import type { SchemaSource } from "./check";
import { SchemaCompatError } from "./types";

const run = promisify(execFile);

/**
 * Run git with an argument array, never a shell string, so a branch or file name
 * cannot be interpreted as shell syntax.
 */
async function git(cwd: string, args: readonly string[]): Promise<string> {
  try {
    const { stdout } = await run("git", [...args], {
      cwd,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
    });
    return stdout;
  } catch (cause) {
    const stderr = (cause as { stderr?: unknown }).stderr;
    const detail = typeof stderr === "string" && stderr.trim() !== "" ? `: ${stderr.trim()}` : "";
    throw new SchemaCompatError(`git ${args.join(" ")} failed${detail}`, { cause });
  }
}

/** Branch names are untrusted PR metadata. Allow only plain ref characters. */
const SAFE_REF = /^(?!-)(?!.*\.\.)[\w./-]+$/;

export async function repoRoot(cwd: string): Promise<string> {
  return (await git(cwd, ["rev-parse", "--show-toplevel"])).trim();
}

/**
 * The commit to compare against: the merge base of `HEAD` and `ref`, resolved once
 * so every later read sees the same commit.
 *
 * Not `ref`'s tip. In CI `HEAD` is the PR's merge commit, built on whatever the
 * base was when the run was triggered; a re-run after the base moves, or a local
 * branch behind its base, would otherwise report everything merged since as
 * reverted by this branch. The merge base is the commit the PR was merged onto
 * (or branched from), so only this branch's own changes are compared.
 */
export async function resolveBase(root: string, ref: string): Promise<string> {
  if (!SAFE_REF.test(ref)) {
    throw new SchemaCompatError(`Refusing unsafe base ref ${JSON.stringify(ref)}`);
  }
  let tip: string;
  try {
    tip = (await git(root, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])).trim();
  } catch (cause) {
    throw new SchemaCompatError(
      `Base ref ${JSON.stringify(ref)} is not available. In CI, check out with ` +
        "`fetch-depth: 0` and fetch the base branch before running the check.",
      { cause },
    );
  }
  try {
    return (await git(root, ["merge-base", "HEAD", tip])).trim();
  } catch (cause) {
    throw new SchemaCompatError(
      `HEAD and ${JSON.stringify(ref)} share no history, so there is no base to compare ` +
        "against. In CI, check out with `fetch-depth: 0` so the merge base is present.",
      { cause },
    );
  }
}

/** The blob id of `file` at `commit`, or `null` if no such file exists there. */
async function blobAt(root: string, commit: string, file: string): Promise<string | null> {
  const entry = await git(root, ["ls-tree", "-z", commit, "--", file]);
  // `<mode> SP <type> SP <object> TAB <path> NUL`
  const match = /^\d+ blob ([0-9a-f]+)\t/.exec(entry);
  return match?.[1] ?? null;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch (cause) {
    if ((cause as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw cause;
  }
}

/** Base side from a commit in git; head side from the working tree. */
export function gitSource(root: string, baseCommit: string): SchemaSource {
  return {
    async listBase() {
      const out = await git(root, ["ls-tree", "-r", "-z", "--name-only", baseCommit, "--", "apps"]);
      return out.split("\0").filter((file) => file !== "");
    },

    async listHead() {
      let products: string[];
      try {
        const entries = await readdir(join(root, "apps"), { withFileTypes: true });
        products = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
      } catch (cause) {
        if ((cause as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw cause;
      }
      const files = products.map((product) => `apps/${product}/core/schema.graphql`);
      const present = await Promise.all(files.map((file) => isFile(join(root, file))));
      return files.filter((_, index) => present[index]);
    },

    async readBase(file) {
      const blob = await blobAt(root, baseCommit, file);
      return blob === null ? null : git(root, ["cat-file", "blob", blob]);
    },

    async readHead(file) {
      const path = join(root, file);
      return (await isFile(path)) ? readFile(path, "utf8") : null;
    },
  };
}
