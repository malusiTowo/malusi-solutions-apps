import { configDefaults, defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    // Fixtures are packages for the end-to-end Stryker test to mutate, each with its
    // own config; they only pass when run the way Stryker runs them.
    exclude: [...configDefaults.exclude, "fixtures/**"],
  },
});
