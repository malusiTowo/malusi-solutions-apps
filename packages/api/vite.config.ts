import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    server: {
      deps: {
        // graphql 16 ships CJS and ESM with no `exports` map. Externalized, Pothos
        // would load the CJS build while test files get the ESM one, and graphql-js
        // rejects a schema from "another module or realm". Inlining Pothos makes
        // both resolve through Vite to the same copy.
        inline: [/@pothos\//],
      },
    },
  },
});
