import { defineConfig } from "vite-plus";

// Stryker runs one package at a time from a sandbox copy of it. Left to discover a
// config, Vitest walks up to the root vite.config.ts and resolves its workspace-wide
// `test.projects` globs against the sandbox, which matches nothing. The file name
// deliberately avoids `vitest.config.*`, so `vp test` never picks this up as the
// project config for tooling/mutation itself.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
  },
});
