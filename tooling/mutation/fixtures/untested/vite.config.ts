import { defineConfig } from "vite-plus";

// The fixture's test depends on this, so a mutation run that ignores a package's own
// config fails its dry run instead of passing silently.
export default defineConfig({
  test: {
    env: { MUTATION_FIXTURE_CONFIG: "loaded" },
  },
});
