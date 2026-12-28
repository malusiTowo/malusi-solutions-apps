import { defineConfig } from "vite-plus";

export default defineConfig({
  test: {
    server: {
      deps: {
        // graphql 16 ships CJS (`main`) and ESM (`module`) builds. Externalised,
        // Inspector loads the CJS one through Node while this package's source gets
        // Vite's ESM one, and graphql's realm check rejects schemas crossing the two.
        // Inlining runs Inspector through Vite too, so both share one instance.
        inline: ["@graphql-inspector/core"],
      },
    },
  },
});
