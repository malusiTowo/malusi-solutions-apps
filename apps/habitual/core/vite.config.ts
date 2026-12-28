import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      // Emits schema.graphql from the Pothos schema. Deliberately needs no env
      // and no database (scripts/schema.ts avoids runtime.ts), so the filtered
      // task environment is a feature here, not a constraint.
      codegen: {
        command: "tsx scripts/schema.ts",
        // Explicit output so a cache hit restores the committed artifact —
        // CI's codegen drift check diffs it, so it must always materialize.
        output: ["schema.graphql"],
      },
      typecheck: {
        command: "tsc --noEmit",
        dependsOn: ["codegen"],
      },
    },
  },
  test: {
    // Integration tests boot PGlite (Postgres compiled to WebAssembly) and apply the
    // committed migrations in `beforeAll`. That takes a few seconds alone and far
    // longer when several files boot at once, past the 10s default.
    hookTimeout: 60_000,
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
