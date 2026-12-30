import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

/**
 * Every unscoped database access goes through `contact/storage.ts`, and these are the
 * operations that use it. Adding one means editing this list, so a reviewer sees it.
 */
const ALLOWED = [
  "contact/leads.ts: lead.countStuck",
  "contact/leads.ts: lead.deleteExpired",
  "contact/leads.ts: lead.markDelivery",
  "contact/leads.ts: lead.save",
  "contact/rate-limit.ts: rateLimit.deleteExpired",
  "contact/rate-limit.ts: rateLimit.hit",
  "contact/rate-limit.ts: rateLimit.peek",
];

const root = fileURLToPath(new URL("..", import.meta.url));
const sources = readdirSync(root, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path) && !path.endsWith(".test.ts"))
  .map((path) => ({ path, text: readFileSync(`${root}/${path}`, "utf8") }));

it("is limited to the reviewed operations", () => {
  const found = sources.flatMap(({ path, text }) =>
    [...text.matchAll(/\brun\(\s*"([^"]+)"/g)].map((match) => `${path}: ${match[1]}`),
  );
  expect(new Set(found)).toEqual(new Set(ALLOWED));
  expect(found).toHaveLength(ALLOWED.length);
});

it("has one way in", () => {
  const users = (pattern: RegExp) =>
    sources.filter(({ text }) => pattern.test(text)).map(({ path }) => path);
  expect(users(/\bunsafeUnscopedQuery\(/)).toEqual(["contact/storage.ts"]);
  expect(users(/\bmakeOps\(/)).toEqual(["db/client.ts"]);
});
