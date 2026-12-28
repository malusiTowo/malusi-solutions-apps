import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadConfigFromFile, mergeConfig } from "vite-plus";

// Vitest's own lookup order for a project config.
const PACKAGE_CONFIG_NAMES = [
  "vitest.config.ts",
  "vitest.config.mts",
  "vitest.config.js",
  "vitest.config.mjs",
  "vite.config.ts",
  "vite.config.mts",
  "vite.config.js",
  "vite.config.mjs",
] as const;

const SETUP_FILE = fileURLToPath(new URL("./vitest.stryker.setup.ts", import.meta.url));

// Stryker runs one package at a time from a sandbox copy of it, and Vitest starts in
// that sandbox. Left to discover a config, Vitest walks up to the root vite.config.ts
// and resolves its workspace-wide `test.projects` globs against the sandbox, which
// matches nothing. So this file is passed explicitly, and it layers the harness
// settings over the package's own config (as `vp test` would load it as a project),
// so package-level test settings such as `server.deps.inline` still apply. The file
// name deliberately avoids `vitest.config.*`, so `vp test` never picks it up as the
// project config for tooling/mutation itself.
export default defineConfig(async (env) => {
  const own = PACKAGE_CONFIG_NAMES.map((name) => path.join(process.cwd(), name)).find(existsSync);
  const loaded = own === undefined ? null : await loadConfigFromFile(env, own);
  return mergeConfig(loaded?.config ?? {}, {
    test: {
      include: ["src/**/*.test.ts"],
      // Runs after Stryker's own setup file, which the runner always puts first.
      setupFiles: [SETUP_FILE],
    },
  });
});
