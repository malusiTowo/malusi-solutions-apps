import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Every unscoped database access in Habitual, pinned. Adding one means editing this
 * list, so a new cross-tenant path cannot arrive without a reviewer seeing it.
 */
const ALLOWED: ReadonlyArray<string> = [
  "scripts/seed.ts: seed.user",
  "src/db/api-keys.ts: apiKey.findByHash",
  "src/db/billing.ts: billing.applySubscription",
  "src/db/billing.ts: billing.findTenantByCustomer",
  "src/db/habits.ts: db.ping",
  "src/db/identity.ts: clerk.deleteMembership",
  "src/db/identity.ts: clerk.deleteOrganization",
  "src/db/identity.ts: clerk.deleteUser",
  "src/db/identity.ts: clerk.upsertMembership",
  "src/db/identity.ts: clerk.upsertOrganization",
  "src/db/identity.ts: clerk.upsertUser",
  "src/db/sms.ts: sms.applyStatusEvent",
];

const root = fileURLToPath(new URL("../..", import.meta.url));

const sourceFiles = (dir: string): ReadonlyArray<string> =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [path] : [];
  });

const UNSCOPED_CALL = /unsafeUnscoped(?:Query|Transaction)\(\s*"([^"]*)"/g;

describe("unscoped database access", () => {
  const files = ["src", "scripts"]
    .flatMap((dir) => sourceFiles(join(root, dir)))
    .map((path) => ({
      path: relative(root, path),
      text: readFileSync(path, "utf8"),
    }));

  it("is limited to the reviewed call sites", () => {
    const found = files.flatMap(({ path, text }) =>
      [...text.matchAll(UNSCOPED_CALL)].map((match) => `${path}: ${match[1]}`),
    );
    expect(found).toHaveLength(ALLOWED.length);
    expect(found).toEqual(expect.arrayContaining([...ALLOWED]));
  });

  it("is never reached around: nothing outside client.ts builds its own ops", () => {
    const offenders = files
      .filter(
        ({ path, text }) => path !== join("src", "db", "client.ts") && /\bmakeOps\(/.test(text),
      )
      .map(({ path }) => path);
    expect(offenders).toEqual([]);
  });
});
