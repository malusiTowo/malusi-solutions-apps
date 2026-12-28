import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { discover, findRepoRoot, readAppId, validateProducts } from "./discover";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function repo(files: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), "maestro-"));
  roots.push(root);
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages: []\n");
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), contents);
  }
  return root;
}

const APP_CONFIG = `const config = { ios: { bundleIdentifier: "x.y" }, android: { package: "com.acme.app" } };`;
const FLOW = "appId: com.acme.app\n---\n- launchApp\n- assertVisible: Hi\n";

describe("readAppId", () => {
  it("reads android.package", () => {
    expect(readAppId(APP_CONFIG)).toBe("com.acme.app");
  });

  it("rejects a missing or malformed package", () => {
    expect(readAppId("export default {}")).toBeNull();
    expect(readAppId(`android: { package: "com.acme; rm -rf /" }`)).toBeNull();
  });
});

describe("discover", () => {
  it("returns nothing, cleanly, when no product has Flows", () => {
    const root = repo({ "apps/acme/mobile/app.config.ts": APP_CONFIG });
    expect(discover(root)).toEqual({ products: [], issues: [] });
    expect(discover(repo({}))).toEqual({ products: [], issues: [] });
  });

  it("treats an empty .maestro folder (or only config/subflows) as no Flows", () => {
    const root = repo({
      "apps/acme/mobile/app.config.ts": APP_CONFIG,
      "apps/acme/mobile/.maestro/config.yaml": "flows: ['*']\n",
      "apps/acme/mobile/.maestro/subflows/login.yaml": FLOW,
    });
    expect(discover(root).products).toEqual([]);
  });

  it("lists top-level Flows with the app's id", () => {
    const root = repo({
      "apps/acme/mobile/app.config.ts": APP_CONFIG,
      "apps/acme/mobile/.maestro/b.yaml": FLOW,
      "apps/acme/mobile/.maestro/a.yml": FLOW,
      "apps/acme/mobile/.maestro/config.yaml": "flows: ['*']\n",
    });
    expect(discover(root)).toEqual({
      products: [
        {
          product: "acme",
          mobileDir: "apps/acme/mobile",
          appId: "com.acme.app",
          flows: ["apps/acme/mobile/.maestro/a.yml", "apps/acme/mobile/.maestro/b.yaml"],
        },
      ],
      issues: [],
    });
  });

  it("refuses product folders that are unsafe to put in a matrix", () => {
    const root = repo({ "apps/Bad$(id)/mobile/.maestro/a.yaml": FLOW });
    const found = discover(root);
    expect(found.products).toEqual([]);
    expect(found.issues[0]?.message).toMatch(/not kebab-case/);
  });

  it("reports a product whose app id cannot be read", () => {
    const root = repo({ "apps/acme/mobile/.maestro/a.yaml": FLOW });
    expect(discover(root).issues[0]?.message).toMatch(/no android.package/);
  });
});

describe("validateProducts", () => {
  it("validates Flows and subflows, and keeps runFlow inside .maestro", () => {
    const root = repo({
      "apps/acme/mobile/app.config.ts": APP_CONFIG,
      "apps/acme/mobile/.maestro/a.yaml":
        "appId: com.acme.app\n---\n- runFlow: ../../../../outside.yaml\n- assertVisible: x\n",
      "apps/acme/mobile/.maestro/subflows/s.yaml": "appId: com.wrong\n---\n- launchApp\n",
      "outside.yaml": FLOW,
    });
    const issues = validateProducts(root, discover(root).products);
    expect(issues.map((i) => [i.file, i.message.split(" ")[0]])).toEqual([
      ["apps/acme/mobile/.maestro/a.yaml", "runFlow"],
      ["apps/acme/mobile/.maestro/subflows/s.yaml", "appId"],
    ]);
  });
});

describe("this repo", () => {
  it("has valid Flows for Habitual", () => {
    const root = findRepoRoot(import.meta.dirname);
    const { products, issues } = discover(root);
    expect(issues).toEqual([]);
    expect(products.map((p) => [p.product, p.appId])).toContainEqual([
      "habitual",
      "com.malusisolutions.habitual",
    ]);
    expect(validateProducts(root, products)).toEqual([]);
  });
});
