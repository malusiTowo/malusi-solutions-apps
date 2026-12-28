import * as path from "node:path";
import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";
import { slugify } from "./src/names";

/**
 * Shared base for every product's Playwright config. Not a runnable config on
 * its own: a product's `e2e/playwright.config.ts` calls `defineE2EConfig`.
 */

export const DEFAULT_E2E_PORT = 3100;
export const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

type Env = Readonly<Record<string, string | undefined>>;

/** `CI=false` and `CI=0` are common "not CI" spellings; anything else non-empty is CI. */
export function isCI(env: Env): boolean {
  const ci = env["CI"]?.trim().toLowerCase();
  return ci !== undefined && ci !== "" && ci !== "0" && ci !== "false";
}

export function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const port = Number(raw);
  if (!/^\d+$/.test(raw.trim()) || !Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(
      `E2E_PORT must be an integer between 1024 and 65535, got ${JSON.stringify(raw)}`,
    );
  }
  return port;
}

/** `E2E_SLOW_MO`: milliseconds between actions, for watchable demo videos. */
export function parseSlowMo(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 0;
  const ms = Number(raw);
  if (!/^\d+$/.test(raw.trim()) || ms > 5_000) {
    throw new Error(
      `E2E_SLOW_MO must be an integer between 0 and 5000, got ${JSON.stringify(raw)}`,
    );
  }
  return ms;
}

export interface E2EWebServer {
  /** Builds the command from the chosen port, e.g. `(p) => \`pnpm --filter @x/api start --port ${p}\``. */
  readonly command: (port: number) => string;
  /** Working directory for the command. Defaults to the config's `testDir`. */
  readonly cwd?: string;
  /** Path polled until it answers 2xx/3xx/400–403. Defaults to `/`. */
  readonly readinessPath?: string;
  /** Cold `next start` on a slow runner can take a while. Defaults to 180 s. */
  readonly timeout?: number;
  readonly env?: Readonly<Record<string, string>>;
}

export interface E2EConfigOptions {
  /** Product slug, used as the first segment of every artifact name. */
  readonly app: string;
  /** Folder holding the specs, normally `import.meta.dirname`. Outputs land beside it. */
  readonly testDir: string;
  readonly webServer?: E2EWebServer;
  readonly defaultPort?: number;
  /** Injected for tests; defaults to `process.env`. */
  readonly env?: Env;
  readonly use?: PlaywrightTestConfig["use"];
}

export function outputPaths(testDir: string) {
  return {
    outputDir: path.join(testDir, "test-results"),
    htmlReport: path.join(testDir, "playwright-report"),
    jsonReport: path.join(testDir, ".artifacts", "results.json"),
  };
}

const videoFor = (size: { width: number; height: number }) =>
  ({
    mode: "on",
    size,
    show: {
      actions: { position: "top-right", cursor: "pointer" },
      test: { level: "title", position: "top-left" },
    },
  }) as const;

export function defineE2EConfig(options: E2EConfigOptions): PlaywrightTestConfig {
  const env = options.env ?? process.env;
  const ci = isCI(env);
  const app = slugify(options.app);
  const port = parsePort(env["E2E_PORT"], options.defaultPort ?? DEFAULT_E2E_PORT);
  const slowMo = parseSlowMo(env["E2E_SLOW_MO"]);
  const baseURL = `http://127.0.0.1:${port}`;
  const out = outputPaths(options.testDir);

  return defineConfig({
    testDir: options.testDir,
    outputDir: out.outputDir,
    metadata: { app },
    fullyParallel: true,
    forbidOnly: ci,
    // One retry in CI only; Playwright marks a pass-on-retry as "flaky" in every
    // reporter, and the job summary lists flakes separately.
    retries: ci ? 1 : 0,
    workers: ci ? 2 : undefined,
    timeout: 60_000,
    expect: { timeout: 10_000 },
    reporter: [
      ["list"],
      ["html", { open: "never", outputFolder: out.htmlReport }],
      ["json", { outputFile: out.jsonReport }],
      ...(ci ? ([["github"]] as const) : []),
    ],
    use: {
      baseURL,
      screenshot: "only-on-failure",
      trace: "retain-on-failure",
      actionTimeout: 15_000,
      navigationTimeout: 30_000,
      contextOptions: { reducedMotion: "reduce" },
      ...(slowMo > 0 && { launchOptions: { slowMo } }),
      ...options.use,
    },
    projects: [
      {
        name: "desktop",
        use: {
          ...devices["Desktop Chrome"],
          viewport: VIEWPORTS.desktop,
          video: videoFor(VIEWPORTS.desktop),
        },
      },
      {
        name: "mobile",
        use: {
          ...devices["Pixel 7"],
          viewport: VIEWPORTS.mobile,
          video: videoFor(VIEWPORTS.mobile),
        },
      },
    ],
    ...(options.webServer && {
      webServer: {
        command: options.webServer.command(port),
        cwd: options.webServer.cwd ?? options.testDir,
        url: `${baseURL}${options.webServer.readinessPath ?? "/"}`,
        // Locally, reuse a server already on the E2E port. In CI an occupied
        // port is an error, so a stray process can't answer for the build.
        reuseExistingServer: !ci,
        timeout: options.webServer.timeout ?? 180_000,
        stdout: "pipe",
        stderr: "pipe",
        // SIGTERM lets `next start` exit cleanly instead of leaving an orphan.
        gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
        env: { ...options.webServer.env, PORT: String(port) },
      },
    }),
  });
}
