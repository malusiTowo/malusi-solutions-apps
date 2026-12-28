import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { type DevApiEnv, isSourceTaggingAllowed } from "../gate";

type ConfigContext = { defaultConfig: NextConfig };
export type NextConfigFactory = (
  phase: string,
  context: ConfigContext,
) => NextConfig | Promise<NextConfig>;

type TurbopackRules = NonNullable<NonNullable<NextConfig["turbopack"]>["rules"]>;
type TurbopackRule = TurbopackRules[string];
type WebpackHook = NonNullable<NextConfig["webpack"]>;

export interface WithAnnotateOptions {
  /** Paths in `data-source` are relative to this. Defaults to the pnpm workspace root. */
  readonly repoRoot?: string;
  /** Defaults to `process.env`. */
  readonly env?: Pick<DevApiEnv, "NODE_ENV" | "VERCEL" | "VERCEL_ENV">;
}

export const LOADER = "@repo/annotate/next/loader";
const SOURCE_GLOBS = ["*.tsx", "*.jsx"] as const;

function findWorkspaceRoot(start: string): string {
  let current = resolve(start);
  for (;;) {
    if (existsSync(join(current, "pnpm-workspace.yaml"))) return current;
    const parent = dirname(current);
    if (parent === current) return resolve(start);
    current = parent;
  }
}

/** Whether `withAnnotate` stamps sources for this Next phase and environment. */
export function shouldTagSources(phase: string, env: WithAnnotateOptions["env"]): boolean {
  return phase === PHASE_DEVELOPMENT_SERVER && isSourceTaggingAllowed(env ?? {});
}

const appendRule = (existing: TurbopackRule | undefined, rule: TurbopackRule): TurbopackRule => {
  if (existing === undefined) return rule;
  const before = Array.isArray(existing) ? existing : [existing];
  const after = Array.isArray(rule) ? rule : [rule];
  return [...before, ...after];
};

/** Add the source-tagging loader to both bundlers. Exported for tests. */
export function addSourceTagging(config: NextConfig, root: string): NextConfig {
  const loader = { loader: LOADER, options: { root } };
  // Turbopack: never node_modules ("foreign"), and only in development as a second guard.
  const rule: TurbopackRule = {
    loaders: [loader],
    condition: { all: ["development", { not: "foreign" }] },
  };
  const rules: TurbopackRules = { ...config.turbopack?.rules };
  for (const glob of SOURCE_GLOBS) rules[glob] = appendRule(rules[glob], rule);

  const userWebpack = config.webpack;
  const webpack: WebpackHook = (webpackConfig, context) => {
    const result = userWebpack ? userWebpack(webpackConfig, context) : webpackConfig;
    if (context.dev) {
      result.module.rules.push({
        test: /\.[jt]sx$/,
        exclude: /node_modules/,
        enforce: "pre",
        use: [loader],
      });
    }
    return result;
  };

  return { ...config, turbopack: { ...config.turbopack, rules }, webpack };
}

/**
 * Wrap a Next config so `next dev` stamps `data-source="file:line"` on host elements.
 * Any other phase — `next build` above all — returns the config untouched, as does a
 * production NODE_ENV or a Vercel environment, so production output carries no tags.
 */
export function withAnnotate(
  config: NextConfig | NextConfigFactory,
  options: WithAnnotateOptions = {},
): NextConfigFactory {
  return async (phase, context) => {
    const resolved = typeof config === "function" ? await config(phase, context) : config;
    if (!shouldTagSources(phase, options.env ?? process.env)) return resolved;
    return addSourceTagging(resolved, options.repoRoot ?? findWorkspaceRoot(process.cwd()));
  };
}
