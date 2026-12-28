import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

// Stryker runs one package at a time from a sandbox copy of it. Left to discover a
// config, Vitest walks up to the root vite.config.ts and resolves its workspace-wide
// `test.projects` globs against the sandbox, which matches nothing. The file name
// deliberately avoids `vitest.config.*`, so `vp test` never picks this up as the
// project config for tooling/mutation itself.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    // Runs after Stryker's own setup file, which the runner always puts first.
    setupFiles: [fileURLToPath(new URL("./vitest.stryker.setup.ts", import.meta.url))],
  },
});
