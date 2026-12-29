/**
 * Fails when production build output contains dev-only annotate code: the web or native
 * overlay, the file-backed store, or `data-source` tags. Run after `pnpm build`:
 *
 *   pnpm annotate:check-bundles
 *
 * Scans every product's Next output (`apps/<product>/api/.next`, client and server) and
 * Expo export (`apps/<product>/mobile/expo-export`). Refuses to pass when it finds no
 * output at all, so a skipped build cannot look like a clean one.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { findForbidden } from "./forbidden";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..");
const appsDir = join(repoRoot, "apps");

/**
 * Top-level `.next` directories that are not shipped: the incremental cache, and `next
 * dev`'s own output (Next 16 keeps it beside the production build).
 */
const SKIPPED_TOP_LEVEL = new Set(["cache", "dev"]);
const SKIPPED_EXTENSIONS = [".map", ".nft.json"];

function* walk(dir: string, depth = 0): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      const skipped =
        entry.name === "node_modules" || (depth === 0 && SKIPPED_TOP_LEVEL.has(entry.name));
      if (!skipped) yield* walk(path, depth + 1);
    } else if (entry.isFile() && !SKIPPED_EXTENSIONS.some((ext) => entry.name.endsWith(ext))) {
      yield path;
    }
  }
}

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

const outputs: string[] = [];
for (const product of readdirSync(appsDir)) {
  for (const output of [join(product, "api", ".next"), join(product, "mobile", "expo-export")]) {
    const dir = join(appsDir, output);
    if (isDirectory(dir)) outputs.push(dir);
  }
}

if (outputs.length === 0) {
  console.error("No production build output found under apps/*/{api/.next,mobile/expo-export}.");
  console.error("Run `pnpm build` first.");
  process.exit(1);
}

let scanned = 0;
const violations: string[] = [];
for (const dir of outputs) {
  let files = 0;
  for (const file of walk(dir)) {
    files++;
    const found = findForbidden(readFileSync(file, "latin1"));
    for (const name of found) violations.push(`${relative(repoRoot, file)}: ${name}`);
  }
  if (files === 0) violations.push(`${relative(repoRoot, dir)}: build output is empty`);
  scanned += files;
  console.log(`scanned ${files} files in ${relative(repoRoot, dir)}`);
}

if (violations.length > 0) {
  console.error("\nDev-only annotate code found in production output:");
  for (const violation of violations) console.error(`  ${violation}`);
  process.exit(1);
}
console.log(`\nOK: ${scanned} production files contain no annotate overlay, store or source tags.`);
