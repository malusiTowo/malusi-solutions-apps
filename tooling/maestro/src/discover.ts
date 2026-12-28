import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { type FlowIssue, validateFlow } from "./validate";

/**
 * Finds every `apps/<product>/mobile/.maestro` folder. The product names end up in
 * a CI matrix and on shell command lines, and they come from a PR's tree, so only
 * plain kebab-case names are accepted.
 */

export const PRODUCT_NAME = /^[a-z][a-z0-9-]{0,39}$/;
/** Reverse-DNS application id, as Android and iOS both require. */
export const APP_ID = /^[a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export type MaestroProduct = {
  readonly product: string;
  /** Repo-relative, e.g. `apps/habitual/mobile`. */
  readonly mobileDir: string;
  readonly appId: string;
  /** Repo-relative paths of the top-level Flows (the ones `maestro test` runs). */
  readonly flows: readonly string[];
};

export type FileIssue = FlowIssue & { readonly file: string };

/** Walks up from `start` to the directory holding `pnpm-workspace.yaml`. */
export function findRepoRoot(start: string): string {
  let dir = resolve(start);
  while (!existsSync(join(dir, "pnpm-workspace.yaml"))) {
    const parent = dirname(dir);
    if (parent === dir) throw new Error(`no pnpm-workspace.yaml above ${start}`);
    dir = parent;
  }
  return dir;
}

/** Reads `android.package` from an Expo `app.config.ts` without executing it. */
export function readAppId(appConfigSource: string): string | null {
  const android = /android\s*:\s*\{[^}]*?\bpackage\s*:\s*["']([^"']+)["']/s.exec(appConfigSource);
  const id = android?.[1];
  return id && APP_ID.test(id) ? id : null;
}

const isFlowFile = (name: string) => /\.ya?ml$/.test(name) && !/^config\.ya?ml$/.test(name);

/** Products with a `.maestro` folder, plus anything wrong with how it is laid out. */
export function discover(root: string): { products: MaestroProduct[]; issues: FileIssue[] } {
  const products: MaestroProduct[] = [];
  const issues: FileIssue[] = [];
  const appsDir = join(root, "apps");
  if (!existsSync(appsDir)) return { products, issues };

  for (const product of readdirSync(appsDir).toSorted()) {
    const mobileDir = join(appsDir, product, "mobile");
    const flowsDir = join(mobileDir, ".maestro");
    if (!existsSync(flowsDir) || !statSync(flowsDir).isDirectory()) continue;

    const rel = (path: string) => relative(root, path);
    if (!PRODUCT_NAME.test(product)) {
      issues.push({
        file: rel(flowsDir),
        message: `product folder "${product}" is not kebab-case`,
      });
      continue;
    }
    const configPath = join(mobileDir, "app.config.ts");
    const appId = existsSync(configPath) ? readAppId(readFileSync(configPath, "utf8")) : null;
    if (!appId) {
      issues.push({ file: rel(configPath), message: "no android.package to check Flows against" });
      continue;
    }

    const flows = readdirSync(flowsDir).filter(isFlowFile).toSorted();
    if (flows.length === 0) continue;
    products.push({
      product,
      mobileDir: rel(mobileDir),
      appId,
      flows: flows.map((f) => rel(join(flowsDir, f))),
    });
  }
  return { products, issues };
}

/** Validates every Flow and subflow of each product. */
export function validateProducts(root: string, products: readonly MaestroProduct[]): FileIssue[] {
  const issues: FileIssue[] = [];
  for (const p of products) {
    const flowsDir = join(root, p.mobileDir, ".maestro");
    const subflowsDir = join(flowsDir, "subflows");
    const files = [
      ...p.flows.map((f) => ({ path: join(root, f), subflow: false })),
      ...(existsSync(subflowsDir)
        ? readdirSync(subflowsDir)
            .filter(isFlowFile)
            .toSorted()
            .map((f) => ({ path: join(subflowsDir, f), subflow: true }))
        : []),
    ];
    for (const file of files) {
      const found = validateFlow(readFileSync(file.path, "utf8"), {
        appId: p.appId,
        subflow: file.subflow,
        fileExists: (path) => {
          const target = resolve(dirname(file.path), path);
          // A runFlow may not reach outside the product's own .maestro folder.
          return !relative(flowsDir, target).startsWith("..") && existsSync(target);
        },
      });
      for (const issue of found) issues.push({ ...issue, file: relative(root, file.path) });
    }
  }
  return issues;
}
