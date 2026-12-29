import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Integration tests boot PGlite and apply the committed migrations in
    // `beforeAll`, which outruns the 10s default when several files boot at once.
    hookTimeout: 60_000,
  },
});
