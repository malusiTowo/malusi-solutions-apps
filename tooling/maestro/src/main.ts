import { appendFileSync } from "node:fs";
import { errorAnnotation } from "./annotate";
import { discover, findRepoRoot, validateProducts } from "./discover";

export type Io = {
  cwd: string;
  env: Record<string, string | undefined>;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
};

const USAGE = `Usage: flows check

Finds every apps/<product>/mobile/.maestro folder and validates its Flows.
Prints the products as JSON; in GitHub Actions also writes \`products\` to
$GITHUB_OUTPUT (an empty list when no product has Flows) and annotates problems.
`;

export async function main(argv: readonly string[], io: Io): Promise<number> {
  if (argv[0] !== "check" || argv.length > 1) {
    io.stderr(USAGE);
    return 2;
  }
  const root = findRepoRoot(io.cwd);
  const found = discover(root);
  const issues = [...found.issues, ...validateProducts(root, found.products)];
  const inActions = io.env.GITHUB_ACTIONS === "true";

  for (const issue of issues) {
    io.stderr(
      inActions
        ? `${errorAnnotation(issue)}\n`
        : `${issue.file}${issue.line === undefined ? "" : `:${issue.line}`}: ${issue.message}\n`,
    );
  }

  const matrix = JSON.stringify(
    found.products.map((p) => ({ product: p.product, mobileDir: p.mobileDir, appId: p.appId })),
  );
  io.stdout(`${matrix}\n`);
  if (io.env.GITHUB_OUTPUT) appendFileSync(io.env.GITHUB_OUTPUT, `products=${matrix}\n`);

  if (found.products.length === 0) io.stderr("No Maestro Flows found; nothing to run.\n");
  return issues.length > 0 ? 1 : 0;
}
