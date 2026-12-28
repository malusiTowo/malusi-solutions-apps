import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  collectArtifacts,
  CollectError,
  findReports,
  isInside,
  MANIFEST_NAME,
  PathEscapeError,
  planArtifacts,
  resolveInside,
  summarize,
  summaryMarkdown,
} from "./artifacts";
import { fakeReport, type FakeTest } from "./testing";

let tmp: string;
let e2eDir: string;
let reportPath: string;
let outDir: string;

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "e2e-collect-")));
  e2eDir = path.join(tmp, "apps", "demo", "api", "e2e");
  reportPath = path.join(e2eDir, ".artifacts", "results.json");
  outDir = path.join(tmp, "artifacts");
  await fs.mkdir(path.dirname(reportPath), { recursive: true });
});

afterEach(async () => {
  await fs.chmod(outDir, 0o700).catch(() => undefined);
  await fs.rm(tmp, { recursive: true, force: true });
});

async function writeResult(name: string, contents = "data"): Promise<string> {
  const file = path.join(e2eDir, "test-results", name);
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, contents);
  return file;
}

async function writeReport(tests: ReadonlyArray<FakeTest>): Promise<void> {
  await fs.writeFile(reportPath, JSON.stringify(fakeReport("Demo", tests)));
}

const video = (p: string) => ({ name: "video", contentType: "video/webm", path: p });
const keyScreen = (file: string, p: string) => ({
  name: `key-screen:${file}`,
  contentType: "image/png",
  path: p,
});

describe("path safety", () => {
  // "...." was found by names.fuzz.test.ts.
  it.each([
    "../x.webm",
    "a/b.webm",
    "a\\b.webm",
    "..",
    ".",
    "....",
    ".hidden.png",
    "",
    "x\u0000.webm",
    "/etc/passwd",
  ])("refuses %j", (name) => {
    expect(() => resolveInside("/opt/cursor/artifacts", name)).toThrow(PathEscapeError);
  });

  it("treats sibling folders with a shared prefix as outside", () => {
    expect(isInside("/opt/cursor/artifacts", "/opt/cursor/artifacts-evil/x")).toBe(false);
    expect(isInside("/opt/cursor/artifacts", "/opt/cursor/artifacts/x")).toBe(true);
    expect(isInside("/opt/cursor/artifacts", "/opt/cursor/artifacts")).toBe(false);
  });
});

describe("planArtifacts", () => {
  it("names videos and key screens predictably and suffixes collisions", () => {
    const report = fakeReport("habitual", [
      {
        title: "shows the hero",
        project: "desktop",
        flow: "landing",
        attempts: [
          {
            status: "passed",
            attachments: [
              video(`${e2eDir}/test-results/a/video.webm`),
              keyScreen("habitual-landing-desktop-hero.png", `${e2eDir}/test-results/a/x.png`),
            ],
          },
        ],
      },
      {
        title: "Another / Landing check",
        project: "desktop",
        flow: "landing",
        attempts: [
          { status: "passed", attachments: [video(`${e2eDir}/test-results/b/video.webm`)] },
        ],
      },
      {
        title: "Sign Up: Nav",
        project: "mobile",
        attempts: [
          { status: "failed", attachments: [video(`${e2eDir}/test-results/c/old.webm`)] },
          {
            status: "passed",
            attachments: [
              video(`${e2eDir}/test-results/c/video.webm`),
              {
                name: "screenshot",
                contentType: "image/png",
                path: `${e2eDir}/test-results/c/f.png`,
              },
            ],
          },
        ],
        outcome: "flaky",
      },
    ]);
    const plan = planArtifacts(report, { sourceRoot: e2eDir });
    expect(plan.files.map((f) => f.file)).toEqual([
      "habitual-landing-desktop.webm",
      "habitual-landing-desktop-hero.png",
      "habitual-landing-desktop-2.webm",
      "habitual-sign-up-nav-mobile.webm",
      "habitual-sign-up-nav-mobile-failure.png",
    ]);
    const flaky = plan.tests[2];
    expect(flaky?.retries).toBe(1);
    expect(flaky?.outcome).toBe("flaky");
    expect(plan.files.some((f) => f.source.endsWith("old.webm"))).toBe(false);
  });

  it("skips sources outside the e2e folder or with the wrong extension", () => {
    const report = fakeReport("habitual", [
      {
        title: "evil",
        project: "desktop",
        attempts: [
          {
            status: "passed",
            attachments: [
              video("/etc/passwd.webm"),
              video(`${e2eDir}/../../secrets.webm`),
              video(`${e2eDir}/test-results/a/video.mp4`),
              video("relative/video.webm"),
            ],
          },
        ],
      },
    ]);
    const plan = planArtifacts(report, { sourceRoot: e2eDir });
    expect(plan.files).toEqual([]);
    expect(plan.skipped).toHaveLength(4);
  });

  it("decodes the guard's problem report and strips ANSI from errors", () => {
    const problems = {
      unexpected: [{ kind: "console", message: "boom", url: "/" }],
      allowed: [],
      reported: [],
    };
    const report = fakeReport("habitual", [
      {
        title: "t",
        project: "desktop",
        outcome: "unexpected",
        attempts: [
          {
            status: "failed",
            errors: [{ message: "\u001b[31mExpected\u001b[39m 1" }],
            attachments: [
              {
                name: "e2e-problems",
                contentType: "application/json",
                body: Buffer.from(JSON.stringify(problems)).toString("base64"),
              },
            ],
          },
        ],
      },
    ]);
    const [test] = planArtifacts(report, { sourceRoot: e2eDir }).tests;
    expect(test?.errors).toEqual(["Expected 1"]);
    expect(test?.problems).toEqual(problems);
  });
});

describe("summary", () => {
  it("counts outcomes and lists failures and flakes separately", () => {
    const report = fakeReport("habitual", [
      { title: "ok", project: "desktop" },
      {
        title: "bad | `x`",
        project: "mobile",
        outcome: "unexpected",
        attempts: [{ status: "failed" }],
      },
      {
        title: "wobbly",
        project: "desktop",
        outcome: "flaky",
        attempts: [{ status: "failed" }, { status: "passed" }],
      },
      { title: "later", project: "desktop", outcome: "skipped", attempts: [{ status: "skipped" }] },
    ]);
    const summary = summarize(planArtifacts(report, { sourceRoot: e2eDir }).tests);
    expect(summary).toMatchObject({ passed: 1, failed: 1, flaky: 1, skipped: 1 });
    const md = summaryMarkdown(summary, ["habitual-ok-desktop.webm"]);
    expect(md).toContain("| 1 | 1 | 1 | 1 |");
    expect(md).toContain("- [mobile] suite › bad    x ");
    expect(md).toContain("### Flaky");
    expect(md).toContain("`habitual-ok-desktop.webm`");
  });
});

describe("collectArtifacts", () => {
  it("skips with a clear message when the default folder does not exist", async () => {
    const result = await collectArtifacts({
      reportPaths: [reportPath],
      outDir,
      explicitOut: false,
    });
    expect(result.status).toBe("skipped");
    if (result.status === "skipped") expect(result.reason).toMatch(/does not exist.*--out/);
  });

  it("creates an explicitly requested folder, copies files and writes the manifest", async () => {
    const v = await writeResult("a/video.webm", "webm-bytes");
    const s = await writeResult("a/habitual-landing-desktop-hero.png", "png-bytes");
    await writeReport([
      {
        title: "hero",
        project: "desktop",
        flow: "landing",
        attempts: [
          {
            status: "passed",
            attachments: [video(v), keyScreen("demo-landing-desktop-hero.png", s)],
          },
        ],
      },
    ]);
    const result = await collectArtifacts({ reportPaths: [reportPath], outDir, explicitOut: true });
    expect(result.status).toBe("collected");
    expect(await fs.readFile(path.join(outDir, "demo-landing-desktop.webm"), "utf8")).toBe(
      "webm-bytes",
    );
    expect(await fs.readFile(path.join(outDir, "demo-landing-desktop-hero.png"), "utf8")).toBe(
      "png-bytes",
    );
    const manifest = JSON.parse(await fs.readFile(path.join(outDir, MANIFEST_NAME), "utf8"));
    expect(manifest.files.map((f: { file: string }) => f.file)).toEqual([
      "demo-landing-desktop.webm",
      "demo-landing-desktop-hero.png",
    ]);
    expect(manifest.files[0]).toMatchObject({
      project: "desktop",
      status: "passed",
      flow: "landing",
      retries: 0,
    });
    expect((await fs.readdir(outDir)).some((f) => f.includes(".tmp-"))).toBe(false);
  });

  it("refuses an output folder it cannot write to", async () => {
    if (process.getuid?.() === 0) return; // root ignores permission bits
    await fs.mkdir(outDir);
    await fs.chmod(outDir, 0o500);
    await writeReport([]);
    await expect(
      collectArtifacts({ reportPaths: [reportPath], outDir, explicitOut: true }),
    ).rejects.toThrow(/not writable/);
  });

  it("tells you to run the suite first when there is no report yet", async () => {
    await fs.mkdir(outDir);
    await expect(collectArtifacts({ reportPaths: [], outDir, explicitOut: true })).rejects.toThrow(
      CollectError,
    );
    await expect(
      collectArtifacts({
        reportPaths: [path.join(tmp, "missing.json")],
        outDir,
        explicitOut: true,
      }),
    ).rejects.toThrow(/pnpm test:e2e/);
  });

  it("skips sources that vanished, escape through a symlink, or are too large", async () => {
    const big = await writeResult("a/big.webm", "x".repeat(2_000));
    const outside = path.join(tmp, "outside.webm");
    await fs.writeFile(outside, "secret");
    const link = path.join(e2eDir, "test-results", "a", "link.webm");
    await fs.symlink(outside, link);
    await writeReport([
      {
        title: "t",
        project: "desktop",
        attempts: [
          {
            status: "passed",
            attachments: [video(`${e2eDir}/test-results/a/gone.webm`), video(link), video(big)],
          },
        ],
      },
    ]);
    const result = await collectArtifacts({
      reportPaths: [reportPath],
      outDir,
      explicitOut: true,
      maxFileBytes: 1_000,
    });
    if (result.status !== "collected") throw new Error("expected a collection");
    expect(result.manifest.files).toEqual([]);
    expect(result.manifest.skipped.map((s) => s.reason)).toEqual([
      expect.stringMatching(/missing/),
      expect.stringMatching(/symlink/),
      expect.stringMatching(/larger than/),
    ]);
    expect(await fs.readdir(outDir)).toEqual([MANIFEST_NAME]);
  });

  it("keeps the .webm and warns when MP4 is requested without ffmpeg", async () => {
    const v = await writeResult("a/video.webm");
    await writeReport([
      { title: "t", project: "desktop", attempts: [{ status: "passed", attachments: [video(v)] }] },
    ]);
    const result = await collectArtifacts({
      reportPaths: [reportPath],
      outDir,
      explicitOut: true,
      mp4: true,
      ffmpeg: path.join(tmp, "no-such-ffmpeg"),
    });
    if (result.status !== "collected") throw new Error("expected a collection");
    expect(result.manifest.warnings).toEqual([expect.stringMatching(/ffmpeg is not available/)]);
    expect(result.manifest.files.map((f) => f.file)).toEqual(["demo-t-desktop.webm"]);
  });

  it("survives several collectors writing into one folder at once", async () => {
    const v = await writeResult("a/video.webm", "v".repeat(100_000));
    await writeReport([
      { title: "t", project: "desktop", attempts: [{ status: "passed", attachments: [video(v)] }] },
    ]);
    const runs = await Promise.all(
      Array.from({ length: 6 }, () =>
        collectArtifacts({ reportPaths: [reportPath], outDir, explicitOut: true }),
      ),
    );
    expect(runs.every((r) => r.status === "collected")).toBe(true);
    expect((await fs.readdir(outDir)).sort()).toEqual(["demo-t-desktop.webm", MANIFEST_NAME]);
    expect((await fs.stat(path.join(outDir, "demo-t-desktop.webm"))).size).toBe(100_000);
    JSON.parse(await fs.readFile(path.join(outDir, MANIFEST_NAME), "utf8"));
  });

  it("finds every app's report", async () => {
    await writeReport([]);
    expect(await findReports(tmp)).toEqual([reportPath]);
    expect(await findReports(path.join(tmp, "nowhere"))).toEqual([]);
  });
});
