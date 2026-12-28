import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import * as fs from "node:fs/promises";
import { constants as fsConstants, renameSync, rmSync } from "node:fs";
import * as path from "node:path";
import {
  claimUniqueName,
  KEY_SCREEN_PREFIX,
  slugify,
  artifactBaseName,
  BASENAME_MAX,
} from "./names";

/**
 * Turns a Playwright JSON report into predictably named files in an artifacts
 * directory (by default `/opt/cursor/artifacts/`), plus `e2e-manifest.json`.
 *
 * The report is treated as untrusted input: every field is read defensively,
 * every source must be a `.webm`/`.png` inside the report's own e2e folder, and
 * every destination is a slug resolved and re-checked inside the output folder.
 */

export const DEFAULT_ARTIFACTS_DIR = "/opt/cursor/artifacts";
export const MANIFEST_NAME = "e2e-manifest.json";
export const DEFAULT_MAX_FILE_BYTES = 512 * 1024 * 1024;
const MAX_ERROR_CHARS = 2_000;
const MAX_PROBLEMS_BYTES = 1024 * 1024;

export class PathEscapeError extends Error {
  override readonly name = "PathEscapeError";
}

export class CollectError extends Error {
  override readonly name = "CollectError";
}

export function isInside(root: string, candidate: string): boolean {
  const rel = path.relative(path.resolve(root), path.resolve(candidate));
  return rel !== "" && rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Resolves a bare file name inside `root`, refusing anything that could leave it. */
export function resolveInside(root: string, fileName: string): string {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    // Artifacts are never dot-files, which also rules out "." and "..".
    fileName.startsWith(".") ||
    /[/\\\0]/.test(fileName)
  ) {
    throw new PathEscapeError(`refusing artifact name ${JSON.stringify(fileName)}`);
  }
  const dest = path.resolve(root, fileName);
  if (!isInside(root, dest) || path.dirname(dest) !== path.resolve(root)) {
    throw new PathEscapeError(`${JSON.stringify(fileName)} resolves outside ${root}`);
  }
  return dest;
}

// ---------------------------------------------------------------------------
// Report parsing (pure)

type Json = unknown;
const obj = (v: Json): Record<string, Json> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, Json>) : {};
const arr = (v: Json): ReadonlyArray<Json> => (Array.isArray(v) ? v : []);
const str = (v: Json): string | undefined => (typeof v === "string" ? v : undefined);
const num = (v: Json): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

// oxlint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;?]*[A-Za-z]/g;

export type ArtifactKind = "video" | "screenshot";

export interface TestRecord {
  readonly app: string;
  readonly title: string;
  readonly titlePath: ReadonlyArray<string>;
  readonly file: string;
  readonly project: string;
  readonly flow: string;
  /** Status of the final attempt: passed, failed, timedOut, skipped, interrupted. */
  readonly status: string;
  /** Playwright's verdict across attempts: expected, unexpected, flaky, skipped. */
  readonly outcome: string;
  readonly retries: number;
  readonly errors: ReadonlyArray<string>;
  readonly problems: Json;
}

export interface PlannedFile {
  readonly kind: ArtifactKind;
  readonly source: string;
  readonly file: string;
  readonly test: TestRecord;
}

export interface Skipped {
  readonly source: string;
  readonly reason: string;
  readonly test?: string;
}

export interface Plan {
  readonly files: ReadonlyArray<PlannedFile>;
  readonly tests: ReadonlyArray<TestRecord>;
  readonly skipped: ReadonlyArray<Skipped>;
}

interface RawTest {
  readonly test: Record<string, Json>;
  readonly titlePath: ReadonlyArray<string>;
  readonly file: string;
}

function* walkSuites(suites: Json, parents: ReadonlyArray<string>, depth = 0): Generator<RawTest> {
  if (depth > 64) return;
  for (const s of arr(suites)) {
    const suite = obj(s);
    const title = str(suite["title"]) ?? "";
    const file = str(suite["file"]) ?? "";
    // The top-level suite is the file; keep its title out of the readable path.
    const here = depth === 0 || title.length === 0 ? parents : [...parents, title];
    for (const sp of arr(suite["specs"])) {
      const spec = obj(sp);
      const specTitle = str(spec["title"]) ?? "";
      for (const t of arr(spec["tests"])) {
        yield { test: obj(t), titlePath: [...here, specTitle], file: str(spec["file"]) ?? file };
      }
    }
    yield* walkSuites(suite["suites"], here, depth + 1);
  }
}

function annotationFlow(annotations: Json): string | undefined {
  for (const a of arr(annotations)) {
    const annotation = obj(a);
    const description = str(annotation["description"]);
    if (annotation["type"] === "flow" && description) return description;
  }
  return undefined;
}

function decodeProblems(attachments: ReadonlyArray<Json>): Json {
  for (const a of attachments) {
    const attachment = obj(a);
    const body = str(attachment["body"]);
    if (attachment["name"] !== "e2e-problems" || body === undefined) continue;
    if (body.length > MAX_PROBLEMS_BYTES) return { truncated: true };
    try {
      return JSON.parse(Buffer.from(body, "base64").toString("utf8")) as Json;
    } catch {
      return { unreadable: true };
    }
  }
  return undefined;
}

function cleanError(e: Json): string {
  const error = obj(e);
  const text = str(error["message"]) ?? str(error["value"]) ?? "";
  const plain = text.replace(ANSI, "");
  return plain.length > MAX_ERROR_CHARS ? `${plain.slice(0, MAX_ERROR_CHARS)}…` : plain;
}

export interface PlanOptions {
  /** Sources outside this folder are skipped. Normally the e2e folder that owns the report. */
  readonly sourceRoot: string;
  /** Names already handed out in this collection; mutated. */
  readonly taken?: Set<string>;
}

export function planArtifacts(report: Json, options: PlanOptions): Plan {
  const taken = options.taken ?? new Set<string>();
  const config = obj(obj(report)["config"]);
  const app = slugify(str(obj(config["metadata"])["app"]) ?? "app");
  const files: PlannedFile[] = [];
  const tests: TestRecord[] = [];
  const skipped: Skipped[] = [];

  for (const raw of walkSuites(obj(report)["suites"], [])) {
    const results = arr(raw.test["results"]);
    const final = obj(results.at(-1));
    const attachments = arr(final["attachments"]);
    const project = str(raw.test["projectName"]) ?? "default";
    const title = raw.titlePath.at(-1) ?? "";
    const flowName =
      annotationFlow(raw.test["annotations"]) ?? annotationFlow(final["annotations"]) ?? title;

    const record: TestRecord = {
      app,
      title,
      titlePath: raw.titlePath,
      file: raw.file,
      project,
      flow: slugify(flowName),
      status: str(final["status"]) ?? "unknown",
      outcome: str(raw.test["status"]) ?? "unknown",
      retries: Math.max(0, results.length - 1),
      errors: arr(final["errors"])
        .map(cleanError)
        .filter((e) => e.length > 0),
      problems: decodeProblems(attachments),
    };
    tests.push(record);

    for (const a of attachments) {
      const attachment = obj(a);
      const name = str(attachment["name"]) ?? "";
      const source = str(attachment["path"]);
      const contentType = str(attachment["contentType"]);
      let kind: ArtifactKind;
      let base: string;
      let ext: string;
      if (name === "video" && contentType === "video/webm") {
        kind = "video";
        ext = ".webm";
        base = artifactBaseName({ app, flow: record.flow, viewport: project });
      } else if (contentType === "image/png" && name.startsWith(KEY_SCREEN_PREFIX)) {
        kind = "screenshot";
        ext = ".png";
        base = slugify(name.slice(KEY_SCREEN_PREFIX.length).replace(/\.png$/i, ""), BASENAME_MAX);
      } else if (contentType === "image/png" && name === "screenshot") {
        kind = "screenshot";
        ext = ".png";
        base = artifactBaseName({ app, flow: record.flow, viewport: project, name: "failure" });
      } else {
        continue;
      }
      if (source === undefined) continue;
      if (!path.isAbsolute(source) || path.extname(source).toLowerCase() !== ext) {
        skipped.push({ source, reason: "unexpected path or extension", test: title });
        continue;
      }
      if (!isInside(options.sourceRoot, source)) {
        skipped.push({ source, reason: `outside ${options.sourceRoot}`, test: title });
        continue;
      }
      files.push({ kind, source, file: claimUniqueName(base, ext, taken), test: record });
    }
  }
  return { files, tests, skipped };
}

// ---------------------------------------------------------------------------
// Summary (pure)

export interface RunSummary {
  readonly passed: number;
  readonly failed: number;
  readonly flaky: number;
  readonly skipped: number;
  readonly failures: ReadonlyArray<{ readonly title: string; readonly project: string }>;
  readonly flakes: ReadonlyArray<{ readonly title: string; readonly project: string }>;
}

const testRef = (t: TestRecord) => ({ title: t.titlePath.join(" › "), project: t.project });

export function summarize(tests: ReadonlyArray<TestRecord>): RunSummary {
  const by = (outcome: string) => tests.filter((t) => t.outcome === outcome);
  return {
    passed: by("expected").length,
    failed: by("unexpected").length,
    flaky: by("flaky").length,
    skipped: by("skipped").length,
    failures: by("unexpected").map(testRef),
    flakes: by("flaky").map(testRef),
  };
}

const mdCell = (s: string) => s.replace(/[|\r\n`]/g, " ").slice(0, 200);

export function summaryMarkdown(summary: RunSummary, artifactNames: ReadonlyArray<string>): string {
  const lines = [
    "## Playwright E2E",
    "",
    "| Passed | Failed | Flaky (passed on retry) | Skipped |",
    "| --- | --- | --- | --- |",
    `| ${summary.passed} | ${summary.failed} | ${summary.flaky} | ${summary.skipped} |`,
  ];
  if (summary.failures.length > 0) {
    lines.push(
      "",
      "### Failed",
      "",
      ...summary.failures.map((f) => `- [${mdCell(f.project)}] ${mdCell(f.title)}`),
    );
  }
  if (summary.flakes.length > 0) {
    lines.push(
      "",
      "### Flaky",
      "",
      ...summary.flakes.map((f) => `- [${mdCell(f.project)}] ${mdCell(f.title)}`),
    );
  }
  if (artifactNames.length > 0) {
    lines.push("", "### Artifacts", "", ...artifactNames.map((n) => `- \`${mdCell(n)}\``));
  }
  return `${lines.join("\n")}\n`;
}

// ---------------------------------------------------------------------------
// Collection (I/O)

export interface CollectOptions {
  readonly reportPaths: ReadonlyArray<string>;
  readonly outDir: string;
  /** The caller named `outDir` (flag or env), so a missing folder is created instead of skipped. */
  readonly explicitOut: boolean;
  readonly mp4?: boolean;
  readonly ffmpeg?: string;
  readonly maxFileBytes?: number;
  readonly log?: (message: string) => void;
}

export interface ManifestFile {
  readonly file: string;
  readonly path: string;
  readonly kind: ArtifactKind | "video-mp4";
  readonly app: string;
  readonly test: string;
  readonly titlePath: ReadonlyArray<string>;
  readonly project: string;
  readonly flow: string;
  readonly status: string;
  readonly outcome: string;
  readonly retries: number;
  readonly errors: ReadonlyArray<string>;
  readonly problems: Json;
}

export interface Manifest {
  readonly generatedAt: string;
  readonly outDir: string;
  readonly reports: ReadonlyArray<string>;
  readonly summary: RunSummary;
  readonly files: ReadonlyArray<ManifestFile>;
  readonly skipped: ReadonlyArray<Skipped>;
  readonly warnings: ReadonlyArray<string>;
}

export type CollectResult =
  | { readonly status: "skipped"; readonly reason: string }
  | { readonly status: "collected"; readonly manifestPath: string; readonly manifest: Manifest };

async function exists(p: string): Promise<boolean> {
  return fs.access(p).then(
    () => true,
    () => false,
  );
}

const tmpName = (dest: string) => `${dest}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;

/** Copy then rename, so a reader never sees a half-written artifact. */
async function atomicCopy(source: string, dest: string): Promise<void> {
  const tmp = tmpName(dest);
  try {
    await fs.copyFile(source, tmp);
    await fs.rename(tmp, dest);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}

async function atomicWrite(dest: string, contents: string): Promise<void> {
  const tmp = tmpName(dest);
  try {
    await fs.writeFile(tmp, contents);
    await fs.rename(tmp, dest);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}

export function ffmpegAvailable(ffmpeg = "ffmpeg"): boolean {
  const probe = spawnSync(ffmpeg, ["-version"], { stdio: "ignore", timeout: 10_000 });
  return probe.error === undefined && probe.status === 0;
}

function toMp4(ffmpeg: string, input: string, output: string): string | undefined {
  const tmp = `${output.slice(0, -4)}.tmp-${process.pid}.mp4`;
  const run = spawnSync(
    ffmpeg,
    // libx264 + yuv420p needs even dimensions; mobile viewports are not always even.
    [
      "-y",
      "-loglevel",
      "error",
      "-i",
      input,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-vf",
      "scale=trunc(iw/2)*2:trunc(ih/2)*2",
      tmp,
    ],
    { stdio: ["ignore", "ignore", "pipe"], timeout: 300_000 },
  );
  if (run.error || run.status !== 0) {
    rmSync(tmp, { force: true });
    return run.error?.message ?? (run.stderr?.toString().trim() || `ffmpeg exited ${run.status}`);
  }
  renameSync(tmp, output);
  return undefined;
}

export async function collectArtifacts(options: CollectOptions): Promise<CollectResult> {
  const log = options.log ?? (() => undefined);
  const outDir = path.resolve(options.outDir);
  const maxBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;

  if (!(await exists(outDir))) {
    if (!options.explicitOut) {
      return {
        status: "skipped",
        reason: `${outDir} does not exist (not a Cloud Agent VM?). Pass --out <dir> or set E2E_ARTIFACTS_DIR to collect anyway.`,
      };
    }
    await fs.mkdir(outDir, { recursive: true });
  }
  const outStat = await fs.stat(outDir);
  if (!outStat.isDirectory()) throw new CollectError(`${outDir} is not a directory`);
  try {
    await fs.access(outDir, fsConstants.W_OK);
  } catch {
    throw new CollectError(`${outDir} is not writable by this user`);
  }

  if (options.reportPaths.length === 0) {
    throw new CollectError("no Playwright JSON report found. Run `pnpm test:e2e` first.");
  }

  const taken = new Set<string>([MANIFEST_NAME]);
  const files: ManifestFile[] = [];
  const skipped: Skipped[] = [];
  const warnings: string[] = [];
  const tests: TestRecord[] = [];

  for (const reportPath of options.reportPaths) {
    let report: Json;
    try {
      report = JSON.parse(await fs.readFile(reportPath, "utf8")) as Json;
    } catch (cause) {
      throw new CollectError(
        `cannot read Playwright report ${reportPath} (${(cause as Error).message}). Run \`pnpm test:e2e\` first; the report is written when the run finishes.`,
      );
    }
    // <e2e>/.artifacts/results.json -> sources must live under <e2e>/.
    const sourceRoot = await fs.realpath(path.dirname(path.dirname(path.resolve(reportPath))));
    const plan = planArtifacts(report, { sourceRoot, taken });
    tests.push(...plan.tests);
    skipped.push(...plan.skipped);

    for (const planned of plan.files) {
      const dest = resolveInside(outDir, planned.file);
      let real: string;
      try {
        real = await fs.realpath(planned.source);
      } catch {
        skipped.push({
          source: planned.source,
          reason: "missing (deleted, or still being written)",
          test: planned.test.title,
        });
        continue;
      }
      if (!isInside(sourceRoot, real)) {
        skipped.push({
          source: planned.source,
          reason: "symlink leaves the e2e folder",
          test: planned.test.title,
        });
        continue;
      }
      const stat = await fs.stat(real);
      if (!stat.isFile()) {
        skipped.push({
          source: planned.source,
          reason: "not a regular file",
          test: planned.test.title,
        });
        continue;
      }
      if (stat.size > maxBytes) {
        skipped.push({
          source: planned.source,
          reason: `larger than ${maxBytes} bytes`,
          test: planned.test.title,
        });
        continue;
      }
      await atomicCopy(real, dest);
      const t = planned.test;
      const entry: ManifestFile = {
        file: planned.file,
        path: dest,
        kind: planned.kind,
        app: t.app,
        test: t.title,
        titlePath: t.titlePath,
        project: t.project,
        flow: t.flow,
        status: t.status,
        outcome: t.outcome,
        retries: t.retries,
        errors: t.errors,
        problems: t.problems,
      };
      files.push(entry);
      log(`  ${planned.kind.padEnd(10)} ${dest}`);
    }
  }

  if (options.mp4) {
    const ffmpeg = options.ffmpeg ?? "ffmpeg";
    if (!ffmpegAvailable(ffmpeg)) {
      warnings.push("MP4 requested but ffmpeg is not available; kept .webm only.");
    } else {
      for (const video of files.filter((f) => f.kind === "video")) {
        const mp4Name = claimUniqueName(video.file.replace(/\.webm$/, ""), ".mp4", taken);
        const dest = resolveInside(outDir, mp4Name);
        const failure = toMp4(ffmpeg, video.path, dest);
        if (failure) {
          warnings.push(`MP4 conversion of ${video.file} failed: ${failure.slice(0, 300)}`);
          continue;
        }
        files.push({ ...video, file: mp4Name, path: dest, kind: "video-mp4" });
        log(`  video-mp4  ${dest}`);
      }
    }
  }

  const manifest: Manifest = {
    generatedAt: new Date().toISOString(),
    outDir,
    reports: options.reportPaths.map((p) => path.resolve(p)),
    summary: summarize(tests),
    files,
    skipped,
    warnings,
  };
  const manifestPath = resolveInside(outDir, MANIFEST_NAME);
  await atomicWrite(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { status: "collected", manifestPath, manifest };
}

/** `apps/<product>/<deployable>/e2e/.artifacts/results.json` reports under `repoRoot`. */
export async function findReports(repoRoot: string): Promise<string[]> {
  const found: string[] = [];
  const appsDir = path.join(repoRoot, "apps");
  for (const product of await fs.readdir(appsDir).catch(() => [] as string[])) {
    const productDir = path.join(appsDir, product);
    for (const deployable of await fs.readdir(productDir).catch(() => [] as string[])) {
      const report = path.join(productDir, deployable, "e2e", ".artifacts", "results.json");
      if (await exists(report)) found.push(report);
    }
  }
  return found.sort();
}
