/**
 * `pnpm test:e2e:collect` — copy the last E2E run's videos and key screenshots
 * into `/opt/cursor/artifacts/` with predictable names, and write
 * `e2e-manifest.json` beside them.
 *
 *   --out <dir>      destination (or E2E_ARTIFACTS_DIR); created if missing
 *   --report <file>  Playwright JSON report; repeatable. Default: every
 *                    apps/<product>/<app>/e2e/.artifacts/results.json
 *   --mp4            also convert videos to .mp4 with ffmpeg (or E2E_MP4=1)
 *   --summary        print a Markdown run summary instead of collecting, and
 *                    append it to $GITHUB_STEP_SUMMARY when that is set
 */
import { appendFile, readFile } from "node:fs/promises";
import * as path from "node:path";
import { parseArgs } from "node:util";
import {
  collectArtifacts,
  CollectError,
  DEFAULT_ARTIFACTS_DIR,
  findReports,
  PathEscapeError,
  planArtifacts,
  summarize,
  summaryMarkdown,
  type TestRecord,
} from "../src/artifacts";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      out: { type: "string" },
      report: { type: "string", multiple: true },
      mp4: { type: "boolean", default: false },
      summary: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
  });
  if (values.help) {
    console.log(
      "usage: pnpm test:e2e:collect [--out <dir>] [--report <file>]... [--mp4] [--summary]",
    );
    return 0;
  }

  const reportPaths = values.report?.length
    ? values.report.map((r) => path.resolve(r))
    : await findReports(repoRoot);

  if (values.summary) {
    const tests: TestRecord[] = [];
    const names: string[] = [];
    for (const reportPath of reportPaths) {
      const report: unknown = JSON.parse(await readFile(reportPath, "utf8"));
      const plan = planArtifacts(report, { sourceRoot: path.dirname(path.dirname(reportPath)) });
      tests.push(...plan.tests);
      names.push(...plan.files.map((f) => f.file));
    }
    const markdown = summaryMarkdown(summarize(tests), names);
    process.stdout.write(markdown);
    const stepSummary = process.env["GITHUB_STEP_SUMMARY"];
    if (stepSummary) await appendFile(stepSummary, markdown);
    return 0;
  }

  const envOut = process.env["E2E_ARTIFACTS_DIR"]?.trim();
  const outDir = values.out ?? (envOut || DEFAULT_ARTIFACTS_DIR);
  const result = await collectArtifacts({
    reportPaths,
    outDir,
    explicitOut: values.out !== undefined || !!envOut,
    mp4: values.mp4 || process.env["E2E_MP4"] === "1",
    log: (m) => console.log(m),
  });

  if (result.status === "skipped") {
    console.log(`test:e2e:collect: skipped. ${result.reason}`);
    return 0;
  }
  const { manifest, manifestPath } = result;
  const { passed, failed, flaky, skipped } = manifest.summary;
  console.log(`  manifest   ${manifestPath}`);
  console.log(
    `Collected ${manifest.files.length} files from ${manifest.reports.length} report(s): ` +
      `${passed} passed, ${failed} failed, ${flaky} flaky, ${skipped} skipped.`,
  );
  for (const s of manifest.skipped) console.warn(`  skipped ${s.source}: ${s.reason}`);
  for (const w of manifest.warnings) console.warn(`  warning: ${w}`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    if (error instanceof CollectError || error instanceof PathEscapeError) {
      console.error(`test:e2e:collect: ${error.message}`);
      process.exit(1);
    }
    throw error;
  },
);
