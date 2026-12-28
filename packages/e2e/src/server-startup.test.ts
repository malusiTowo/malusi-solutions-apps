import { spawn } from "node:child_process";
import * as fs from "node:fs/promises";
import { createRequire } from "node:module";
import * as net from "node:net";
import * as path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Drives the real Playwright CLI against tiny Node servers to prove how the
 * shared `webServer` config behaves when startup goes wrong. The probe spec
 * only uses the `request` fixture, so no browser is needed.
 */

const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
// Under `**/e2e/.artifacts/` (gitignored) so the config can import the factory.
const workDir = path.join(import.meta.dirname, "..", ".artifacts", `startup-${process.pid}`);

const server = (status: number, delayMs = 0) =>
  `node -e "setTimeout(() => require('http').createServer((q, s) => { s.statusCode = ${status}; s.end('x'); }).listen(+process.env.PORT, '127.0.0.1'), ${delayMs})"`;

beforeAll(async () => {
  await fs.mkdir(workDir, { recursive: true });
  await fs.writeFile(
    path.join(workDir, "playwright.config.ts"),
    `import { defineE2EConfig } from "../../playwright.config";
const config = defineE2EConfig({
  app: "startup",
  testDir: import.meta.dirname,
  webServer: { command: () => process.env.STARTUP_COMMAND ?? "false", timeout: Number(process.env.STARTUP_TIMEOUT) },
});
export default { ...config, testMatch: "*.pw.ts", reporter: "line", projects: [{ name: "probe" }] };
`,
  );
  await fs.writeFile(
    path.join(workDir, "probe.pw.ts"),
    `import { expect, test } from "@playwright/test";
test("server answers", async ({ request }) => { expect((await request.get("/")).status()).toBe(200); });
`,
  );
});

afterAll(async () => {
  await fs.rm(workDir, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = net.createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as net.AddressInfo;
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

async function portIsFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect(port, "127.0.0.1");
    socket.once("connect", () => {
      socket.destroy();
      resolve(false);
    });
    socket.once("error", () => resolve(true));
  });
}

function runPlaywright(
  env: Record<string, string>,
): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [cli, "test", "-c", path.join(workDir, "playwright.config.ts")],
      {
        cwd: workDir,
        env: { ...process.env, CI: "", FORCE_COLOR: "0", STARTUP_TIMEOUT: "5000", ...env },
      },
    );
    let output = "";
    child.stdout.on("data", (d) => (output += d));
    child.stderr.on("data", (d) => (output += d));
    child.on("close", (code) => resolve({ code, output }));
  });
}

describe("webServer startup", { timeout: 60_000 }, () => {
  it("waits on the readiness URL for a slow cold start, then stops the server", async () => {
    const port = await freePort();
    const run = await runPlaywright({
      E2E_PORT: String(port),
      STARTUP_COMMAND: server(200, 1_500),
    });
    expect(run.output).toContain("1 passed");
    expect(run.code).toBe(0);
    expect(await portIsFree(port)).toBe(true);
  });

  it.each([
    [500, "a readiness URL answering 500"],
    [404, "a readiness URL answering 404"],
  ])("fails clearly on %s (%s) and leaves no server behind", async (status) => {
    const port = await freePort();
    const run = await runPlaywright({
      E2E_PORT: String(port),
      STARTUP_COMMAND: server(status),
      STARTUP_TIMEOUT: "3000",
    });
    expect(run.code).not.toBe(0);
    expect(run.output).toMatch(/Timed out waiting 3000ms from config\.webServer/);
    expect(await portIsFree(port)).toBe(true);
  });

  it("fails clearly when the server crashes on boot", async () => {
    const port = await freePort();
    const run = await runPlaywright({
      E2E_PORT: String(port),
      STARTUP_COMMAND: `node -e "process.exit(3)"`,
    });
    expect(run.code).not.toBe(0);
    expect(run.output).toMatch(/config\.webServer was not able to start\. Exit code: 3/);
  });

  describe("when another process already holds the port", () => {
    let occupant: net.Server;
    let port: number;
    const sockets = new Set<net.Socket>();

    beforeAll(async () => {
      port = await freePort();
      occupant = net
        .createServer((socket) => {
          sockets.add(socket);
          socket.on("close", () => sockets.delete(socket));
          socket.end("HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok");
        })
        .listen(port, "127.0.0.1");
      await new Promise((r) => occupant.once("listening", r));
    });

    afterAll(async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise((r) => occupant.close(r));
    });

    it("refuses to run against it in CI", async () => {
      const run = await runPlaywright({
        CI: "1",
        E2E_PORT: String(port),
        STARTUP_COMMAND: server(200),
      });
      expect(run.code).not.toBe(0);
      expect(run.output).toMatch(/is already used/);
    });

    it("reuses it locally", async () => {
      const run = await runPlaywright({
        E2E_PORT: String(port),
        STARTUP_COMMAND: `node -e "process.exit(9)"`,
      });
      expect(run.output).toContain("1 passed");
      expect(run.code).toBe(0);
    });
  });
});
