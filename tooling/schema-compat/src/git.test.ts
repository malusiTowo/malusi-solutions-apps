import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { APPROVALS_FILE } from "./approvals";
import { runCheck } from "./check";
import { gitSource, repoRoot, resolveBase } from "./git";
import { ExitCode, main, type MainIo } from "./main";
import { approvalsJson, SCHEMA, schemaPath } from "./testing";

const REMOVED = SCHEMA.replace("  habit(id: String!): String\n", "");
const ADDED = SCHEMA.replace("  habits: [String!]!\n", "  habits: [String!]!\n  count: Int\n");

let repo: string;

function git(...args: string[]): string {
  return execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
}

function write(file: string, content: string): void {
  const path = join(repo, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

function commit(message: string): void {
  git("add", "-A");
  git("commit", "--quiet", "--allow-empty", "-m", message);
}

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), "schema-compat-"));
  git("init", "--quiet", "--initial-branch=develop");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Test");
  git("config", "commit.gpgsign", "false");
  write(schemaPath("habitual"), SCHEMA);
  write(APPROVALS_FILE, approvalsJson([]));
  commit("base");
  git("checkout", "--quiet", "-b", "feature");
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

async function check(ref = "develop") {
  const root = await repoRoot(repo);
  return runCheck(gitSource(root, await resolveBase(root, ref)), APPROVALS_FILE);
}

describe("resolveBase", () => {
  it.each(["-x", "--output=/tmp/x", "a..b", "$(id)", "a b", "feature;rm -rf /", "a\nb", ""])(
    "refuses the unsafe ref %j without running git",
    async (ref) => {
      await expect(resolveBase(repo, ref)).rejects.toThrow(/unsafe base ref/);
    },
  );

  it("explains a base ref missing from a shallow or partial clone", async () => {
    await expect(resolveBase(repo, "origin/develop")).rejects.toThrow(/fetch-depth: 0/);
  });

  it("accepts ordinary branch names with dots, slashes and underscores", async () => {
    git("branch", "release/2026.12_rc-1", "develop");
    await expect(resolveBase(repo, "release/2026.12_rc-1")).resolves.toMatch(/^[0-9a-f]{40}$/);
  });
});

describe("gitSource", () => {
  it("passes with no changes on the first commit of a branch", async () => {
    const result = await check();
    expect(result.passed).toBe(true);
    expect(result.reports.map((r) => r.status)).toEqual(["unchanged"]);
  });

  it("passes when the repo has no product schemas", async () => {
    git("rm", "--quiet", "-r", "apps");
    commit("drop apps");
    const result = await check("feature");
    expect(result).toMatchObject({ reports: [], passed: true });
  });

  it("compares the working tree, including uncommitted edits", async () => {
    write(schemaPath("habitual"), ADDED);
    const result = await check();
    expect(result.passed).toBe(true);
    expect(result.reports[0]?.changes.map((c) => c.path)).toEqual(["Query.count"]);
  });

  it("fails a committed breaking change and passes once approved in the PR", async () => {
    write(schemaPath("habitual"), REMOVED);
    commit("remove habit");
    expect((await check()).passed).toBe(false);

    write(
      APPROVALS_FILE,
      approvalsJson([
        { product: "habitual", type: "FIELD_REMOVED", path: "Query.habit", reason: "Unused." },
      ]),
    );
    commit("approve");
    expect((await check()).passed).toBe(true);
  });

  it("does not honour an approval that is already on the base branch", async () => {
    const approval = {
      product: "habitual",
      type: "FIELD_REMOVED",
      path: "Query.habit",
      reason: "Approved in an earlier PR.",
    };
    git("checkout", "--quiet", "develop");
    write(APPROVALS_FILE, approvalsJson([approval]));
    commit("old approval");
    git("checkout", "--quiet", "feature");
    git("merge", "--quiet", "--no-edit", "develop");
    write(schemaPath("habitual"), REMOVED);
    commit("remove habit");
    expect((await check()).passed).toBe(false);
  });

  it("reports new and deleted product schemas", async () => {
    git("checkout", "--quiet", "develop");
    write(schemaPath("legacy"), SCHEMA);
    commit("legacy product");
    git("checkout", "--quiet", "feature");
    git("merge", "--quiet", "--no-edit", "develop");
    git("rm", "--quiet", schemaPath("legacy"));
    write(schemaPath("acme"), SCHEMA);
    commit("swap products");

    const result = await check();
    expect(result.reports.map((r) => [r.product, r.status])).toEqual([
      ["acme", "new"],
      ["habitual", "unchanged"],
      ["legacy", "deleted"],
    ]);
    expect(result.passed).toBe(false);
  });

  it("compares a merge commit against the base tip, so base-only changes are not attributed to the PR", async () => {
    write(schemaPath("habitual"), ADDED);
    commit("add count");
    git("checkout", "--quiet", "develop");
    write(schemaPath("acme"), SCHEMA);
    commit("unrelated product on develop");
    git("checkout", "--quiet", "--detach", "feature");
    git("merge", "--quiet", "--no-edit", "develop");

    const result = await check();
    expect(result.reports.map((r) => [r.product, r.status])).toEqual([
      ["acme", "unchanged"],
      ["habitual", "changed"],
    ]);
    expect(result.passed).toBe(true);
  });

  it("re-running a PR after its base moves still compares against the commit it was merged onto", async () => {
    write(schemaPath("habitual"), ADDED);
    commit("add count");
    // What actions/checkout builds: the PR merged onto the base as it was then.
    git("checkout", "--quiet", "--detach", "develop");
    git("merge", "--quiet", "--no-edit", "feature");
    const mergeCommit = git("rev-parse", "HEAD");
    // Another PR lands before the re-run, so the fetched base tip has a new field.
    git("checkout", "--quiet", "develop");
    write(schemaPath("habitual"), SCHEMA.replace("  habits:", "  streak: Int\n  habits:"));
    commit("another PR lands");
    git("checkout", "--quiet", "--detach", mergeCommit);

    const result = await check();
    expect(result.passed).toBe(true);
    expect(result.reports[0]?.changes.map((c) => `${c.type} ${c.path}`)).toEqual([
      "FIELD_ADDED Query.count",
    ]);
  });

  it("a branch behind its base is compared with its fork point, not the base tip", async () => {
    git("checkout", "--quiet", "develop");
    write(schemaPath("habitual"), SCHEMA.replace("  habits:", "  streak: Int\n  habits:"));
    commit("develop moves on");
    git("checkout", "--quiet", "feature");

    const result = await check();
    expect(result.passed).toBe(true);
    expect(result.reports[0]?.status).toBe("unchanged");
  });

  it("reads base approvals at the merge base too", async () => {
    const approval = {
      product: "habitual",
      type: "FIELD_REMOVED",
      path: "Query.habit",
      reason: "Unused since v1.3.",
    };
    git("checkout", "--quiet", "develop");
    write(APPROVALS_FILE, approvalsJson([approval]));
    commit("the same entry lands on develop after the branch point");
    git("checkout", "--quiet", "feature");
    write(schemaPath("habitual"), REMOVED);
    write(APPROVALS_FILE, approvalsJson([approval]));
    commit("remove habit, approved");

    expect((await check()).passed).toBe(true);
  });

  it("explains a base that shares no history with HEAD", async () => {
    git("checkout", "--quiet", "--orphan", "unrelated");
    commit("unrelated root");
    git("checkout", "--quiet", "feature");
    await expect(resolveBase(repo, "unrelated")).rejects.toThrow(/share no history/);
  });

  it("reads the base at the commit resolved up front, even if the ref moves", async () => {
    const root = await repoRoot(repo);
    const commitId = await resolveBase(root, "develop");
    git("checkout", "--quiet", "develop");
    write(schemaPath("habitual"), REMOVED);
    commit("moves develop");
    git("checkout", "--quiet", "feature");

    const base = await gitSource(root, commitId).readBase(schemaPath("habitual"));
    expect(base).toBe(SCHEMA);
  });

  it("ignores a directory that happens to be named schema.graphql", async () => {
    write("apps/odd/core/schema.graphql/README", "not a schema");
    commit("odd layout");
    const result = await check("feature");
    expect(result.reports.map((r) => r.product)).toEqual(["habitual"]);
  });
});

describe("main", () => {
  let output: { stdout: string; stderr: string };
  let summary: string;

  function io(env: Record<string, string> = {}, cwd = repo): MainIo {
    return {
      cwd,
      env: { GITHUB_STEP_SUMMARY: summary, ...env },
      stdout: (text) => {
        output.stdout += text;
      },
      stderr: (text) => {
        output.stderr += text;
      },
    };
  }

  const readSummary = () => readFileSync(summary, "utf8");

  beforeEach(() => {
    output = { stdout: "", stderr: "" };
    summary = join(repo, "..", `${repo.split("/").pop() ?? "x"}-summary.md`);
    writeFileSync(summary, "");
  });

  afterEach(() => {
    rmSync(summary, { force: true });
  });

  it("exits 0 and writes the summary when compatible", async () => {
    write(schemaPath("habitual"), ADDED);
    expect(await main(["--base", "develop"], io())).toBe(ExitCode.Passed);
    expect(readSummary()).toContain("**Passed.**");
    expect(output.stdout).toContain("Schema compatibility: passed");
  });

  it("exits 1 on a breaking change and annotates it under GitHub Actions", async () => {
    write(schemaPath("habitual"), REMOVED);
    expect(await main(["--base", "develop"], io({ GITHUB_ACTIONS: "true" }))).toBe(ExitCode.Failed);
    expect(output.stdout).toContain(
      `::error file=${schemaPath("habitual")},title=Unapproved breaking change (FIELD_REMOVED)::`,
    );
    expect(readSummary()).toContain("### Unapproved breaking changes");
  });

  it("runs the free-form log with workflow commands off, and annotations after resuming", async () => {
    write(schemaPath("habitual"), REMOVED);
    await main(["--base", "develop"], io({ GITHUB_ACTIONS: "true" }));
    const lines = output.stdout.trimEnd().split("\n");
    const token = /^::stop-commands::([0-9a-f-]{36})$/.exec(lines[0] ?? "")?.[1];
    expect(token).toBeDefined();
    const resume = lines.indexOf(`::${token}::`);
    expect(resume).toBeGreaterThan(0);
    expect(lines.slice(1, resume).some((l) => l.startsWith("::"))).toBe(false);
    expect(lines.slice(resume + 1)).toEqual([
      expect.stringMatching(/^::error file=apps\/habitual\/core\/schema\.graphql,/),
    ]);
  });

  it("resumes workflow commands even when the run errors", async () => {
    expect(await main(["--base", "origin/develop"], io({ GITHUB_ACTIONS: "true" }))).toBe(
      ExitCode.Error,
    );
    const token = /^::stop-commands::(\S+)\n/.exec(output.stdout)?.[1];
    expect(output.stdout.endsWith(`::${token}::\n`)).toBe(true);
  });

  it("names the merge base in the summary", async () => {
    const mergeBase = git("rev-parse", "develop");
    await main(["--base", "develop"], io());
    expect(readSummary()).toContain(
      `Compared against \`${mergeBase.slice(0, 12)}\`, the merge base with \`develop\``,
    );
  });

  it("follows the documented re-approval flow end to end", async () => {
    const original = {
      product: "habitual",
      type: "FIELD_REMOVED",
      path: "Query.habit",
      reason: "Removed in v1.3.",
    };
    git("checkout", "--quiet", "develop");
    write(APPROVALS_FILE, approvalsJson([original]));
    commit("an earlier PR's approval, merged");
    git("checkout", "--quiet", "feature");
    git("merge", "--quiet", "--no-edit", "develop");
    write(schemaPath("habitual"), REMOVED);
    commit("the field goes again");

    expect(await main(["--base", "develop"], io())).toBe(ExitCode.Failed);

    const again = { ...original, reason: "Removed again in v2; v1.2 clients are retired." };
    write(APPROVALS_FILE, approvalsJson([original, again]));
    commit("re-approve, keeping the old entry");
    expect(await main(["--base", "develop"], io())).toBe(ExitCode.Passed);
  });

  it("does not print annotations outside GitHub Actions", async () => {
    write(schemaPath("habitual"), REMOVED);
    await main(["--base", "develop"], io());
    expect(output.stdout).not.toContain("::error");
  });

  it("works from a subdirectory of the repo", async () => {
    expect(await main(["--base", "develop"], io({}, join(repo, "apps")))).toBe(ExitCode.Passed);
  });

  it("honours --approvals", async () => {
    write(schemaPath("habitual"), REMOVED);
    write(
      "approvals.json",
      approvalsJson([
        { product: "habitual", type: "FIELD_REMOVED", path: "Query.habit", reason: "Unused." },
      ]),
    );
    expect(await main(["--base", "develop", "--approvals", "approvals.json"], io())).toBe(
      ExitCode.Passed,
    );
  });

  it.each([
    [[]],
    [["--base"]],
    [["--base", ""]],
    [["--base", "develop", "extra"]],
    [["--base", "develop", "--bogus"]],
    [["--base", "develop", "--approvals", ""]],
  ])("exits 2 with usage for bad arguments %j", async (argv) => {
    expect(await main(argv, io())).toBe(ExitCode.Error);
    expect(output.stderr).toContain("Usage:");
  });

  it("prints usage for --help", async () => {
    expect(await main(["--help"], io())).toBe(ExitCode.Passed);
    expect(output.stdout).toContain("Usage:");
  });

  it("exits 2 and records the error when the base ref is missing", async () => {
    expect(await main(["--base", "origin/develop"], io())).toBe(ExitCode.Error);
    expect(output.stderr).toContain("fetch-depth: 0");
    expect(readSummary()).toContain("**Error.**");
  });

  it("exits 2 on an approvals file with invalid JSON", async () => {
    write(APPROVALS_FILE, "{ not json");
    expect(await main(["--base", "develop"], io())).toBe(ExitCode.Error);
    expect(output.stderr).toContain("is not valid JSON");
  });

  it("skips the summary when GITHUB_STEP_SUMMARY is unset", async () => {
    expect(await main(["--base", "develop"], { ...io(), env: {} })).toBe(ExitCode.Passed);
    expect(readSummary()).toBe("");
  });
});
