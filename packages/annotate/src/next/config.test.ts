import type { NextConfig } from "next";
import {
  PHASE_DEVELOPMENT_SERVER,
  PHASE_PRODUCTION_BUILD,
  PHASE_PRODUCTION_SERVER,
} from "next/constants";
import { describe, expect, it } from "vitest";
import { LOADER, withAnnotate } from "./config";

const context = { defaultConfig: {} };
const base: NextConfig = { reactStrictMode: true, transpilePackages: ["@repo/ui"] };

describe("withAnnotate", () => {
  it("adds the loader for next dev, outside node_modules and only in development", async () => {
    const config = await withAnnotate(base, {
      repoRoot: "/repo",
      env: { NODE_ENV: "development" },
    })(PHASE_DEVELOPMENT_SERVER, context);
    expect(config.reactStrictMode).toBe(true);
    const rule = config.turbopack?.rules?.["*.tsx"];
    expect(rule).toEqual({
      loaders: [{ loader: LOADER, options: { root: "/repo" } }],
      condition: { all: ["development", { not: "foreign" }] },
    });
    expect(config.turbopack?.rules?.["*.jsx"]).toEqual(rule);
  });

  it("returns the config untouched for next build and next start", async () => {
    for (const phase of [PHASE_PRODUCTION_BUILD, PHASE_PRODUCTION_SERVER]) {
      const config = await withAnnotate(base, { env: { NODE_ENV: "development" } })(phase, context);
      expect(config).toBe(base);
    }
  });

  it("refuses a production NODE_ENV or Vercel even under next dev", async () => {
    for (const env of [{ NODE_ENV: "production" }, { NODE_ENV: "development", VERCEL: "1" }]) {
      const config = await withAnnotate(base, { env })(PHASE_DEVELOPMENT_SERVER, context);
      expect(config).toBe(base);
    }
  });

  it("keeps existing Turbopack rules and a user webpack hook", async () => {
    const userRule = { loaders: ["svg-loader"] };
    const calls: string[] = [];
    const config = await withAnnotate(
      async () => ({
        turbopack: { rules: { "*.tsx": userRule } },
        webpack: (webpackConfig: { module: { rules: unknown[] } }) => {
          calls.push("user");
          return webpackConfig;
        },
      }),
      { repoRoot: "/repo", env: { NODE_ENV: "development" } },
    )(PHASE_DEVELOPMENT_SERVER, context);
    const rules = config.turbopack?.rules?.["*.tsx"];
    expect(Array.isArray(rules) && rules[0]).toEqual(userRule);

    const webpackConfig = { module: { rules: [] as unknown[] } };
    config.webpack?.(webpackConfig, { dev: true } as never);
    expect(calls).toEqual(["user"]);
    expect(webpackConfig.module.rules).toHaveLength(1);

    const prodWebpack = { module: { rules: [] as unknown[] } };
    config.webpack?.(prodWebpack, { dev: false } as never);
    expect(prodWebpack.module.rules).toHaveLength(0);
  });
});
