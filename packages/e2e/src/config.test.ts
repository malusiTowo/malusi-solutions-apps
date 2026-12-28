import type { PlaywrightTestConfig } from "@playwright/test";
import { describe, expect, it } from "vitest";
import {
  defineE2EConfig,
  isCI,
  outputPaths,
  parsePort,
  parseSlowMo,
  VIEWPORTS,
} from "../playwright.config";

const base = {
  app: "Habitual",
  testDir: "/repo/apps/habitual/api/e2e",
  webServer: { command: (port: number) => `next start --port ${port}` },
};

type Project = { name?: string; use?: Record<string, unknown> };
type Server = Exclude<PlaywrightTestConfig["webServer"], ReadonlyArray<unknown> | undefined>;
const serverOf = (config: PlaywrightTestConfig) => config.webServer as Server;

describe("defineE2EConfig", () => {
  it("defines desktop 1280×800 and mobile 390×844 Chromium projects that always record video", () => {
    const config = defineE2EConfig({ ...base, env: {} });
    const projects = config.projects as ReadonlyArray<Project>;
    expect(projects.map((p) => p.name)).toEqual(["desktop", "mobile"]);
    const [desktop, mobile] = projects;
    expect(desktop?.use).toMatchObject({
      viewport: VIEWPORTS.desktop,
      defaultBrowserType: "chromium",
    });
    expect(mobile?.use).toMatchObject({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      defaultBrowserType: "chromium",
    });
    expect(String(mobile?.use?.["userAgent"])).toMatch(/Mobile/);
    for (const p of projects) expect(p.use?.["video"]).toMatchObject({ mode: "on" });
    expect(config.use).toMatchObject({
      screenshot: "only-on-failure",
      trace: "retain-on-failure",
      contextOptions: { reducedMotion: "reduce" },
    });
    expect(config.metadata).toEqual({ app: "habitual" });
  });

  it("writes outputs beside the specs and never opens the HTML report", () => {
    const config = defineE2EConfig({ ...base, env: {} });
    const out = outputPaths(base.testDir);
    expect(config.outputDir).toBe(out.outputDir);
    expect(config.reporter).toEqual(
      expect.arrayContaining([
        ["html", { open: "never", outputFolder: out.htmlReport }],
        ["json", { outputFile: out.jsonReport }],
      ]),
    );
  });

  it("is lenient locally: no retries, .only allowed, an existing server reused", () => {
    const config = defineE2EConfig({ ...base, env: {} });
    expect(config.retries).toBe(0);
    expect(config.forbidOnly).toBe(false);
    expect(serverOf(config).reuseExistingServer).toBe(true);
  });

  it("is strict in CI: one reported retry, no .only, and an occupied port is an error", () => {
    const config = defineE2EConfig({ ...base, env: { CI: "1" } });
    expect(config.retries).toBe(1);
    expect(config.forbidOnly).toBe(true);
    expect(serverOf(config).reuseExistingServer).toBe(false);
    expect(config.reporter).toEqual(expect.arrayContaining([["github"]]));
  });

  it("waits on a readiness URL with a generous timeout and shuts the server down cleanly", () => {
    const server = serverOf(defineE2EConfig({ ...base, env: {} }));
    expect(server).toMatchObject({
      command: "next start --port 3100",
      url: "http://127.0.0.1:3100/",
      timeout: 180_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    });
    expect(defineE2EConfig({ ...base, env: {} }).use?.baseURL).toBe("http://127.0.0.1:3100");
  });

  it("takes the port from E2E_PORT", () => {
    const config = defineE2EConfig({ ...base, env: { E2E_PORT: "4555" } });
    expect(serverOf(config).url).toBe("http://127.0.0.1:4555/");
    expect(serverOf(config).command).toBe("next start --port 4555");
  });
});

describe("environment parsing", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["0", false],
    ["false", false],
    ["FALSE", false],
    ["1", true],
    ["true", true],
  ])("CI=%j is CI: %s", (value, expected) => {
    expect(isCI(value === undefined ? {} : { CI: value })).toBe(expected);
  });

  it.each(["0", "80", "65536", "3100.5", "abc", "-1", "1e4", " 3100 x"])(
    "rejects E2E_PORT=%j",
    (raw) => {
      expect(() => parsePort(raw, 3100)).toThrow(/E2E_PORT/);
    },
  );

  it("slows actions down only when E2E_SLOW_MO is set", () => {
    expect(defineE2EConfig({ ...base, env: {} }).use?.launchOptions).toBeUndefined();
    expect(defineE2EConfig({ ...base, env: { E2E_SLOW_MO: "250" } }).use?.launchOptions).toEqual({
      slowMo: 250,
    });
    expect(() => parseSlowMo("fast")).toThrow(/E2E_SLOW_MO/);
    expect(() => parseSlowMo("9000")).toThrow(/E2E_SLOW_MO/);
  });

  it("falls back when E2E_PORT is unset or blank", () => {
    expect(parsePort(undefined, 3100)).toBe(3100);
    expect(parsePort("  ", 3100)).toBe(3100);
  });
});
