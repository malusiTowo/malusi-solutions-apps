import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      build: {
        command: "next build",
        dependsOn: [{ task: "build", from: "dependencies" }],
        // Cached tasks run with a filtered environment: only the vars below
        // (fingerprinted) plus vp's common set (CI, NEXT_*, PATH, …) reach the
        // task. Add a new env var here or the cache will span changes to it —
        // and `next build` won't see it at all.
        env: ["NODE_ENV", "SKIP_ENV_VALIDATION", "SITE_PROTOTYPES_ENABLED"],
        // Don't archive Next's incremental build cache.
        output: [".next/**", "!.next/cache/**"],
      },
      typecheck: {
        command: "tsc --noEmit",
      },
    },
  },
});
