import { createRequire } from "node:module";
import * as path from "node:path";
import { defineE2EConfig } from "@repo/e2e/config";

const appDir = path.resolve(import.meta.dirname, "..");
// Resolved rather than taken from PATH: CI puts `vp`, not `pnpm`, on PATH, and
// a bare `next` only resolves when the runner happens to add node_modules/.bin.
const nextBin = createRequire(path.join(appDir, "package.json")).resolve("next/dist/bin/next");

/**
 * Runs against a production build (`pnpm build` first). No Clerk, Neon, Stripe,
 * Sentry or PostHog keys are needed: public pages render their unconfigured
 * states and the `health` field answers without a database.
 */
export default defineE2EConfig({
  app: "habitual",
  testDir: import.meta.dirname,
  webServer: {
    command: (port) => `node ${JSON.stringify(nextBin)} start --port ${port} --hostname 127.0.0.1`,
    cwd: appDir,
    env: { SKIP_ENV_VALIDATION: "1" },
  },
});
