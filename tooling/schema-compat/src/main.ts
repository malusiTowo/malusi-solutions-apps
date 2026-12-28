import { appendFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { APPROVALS_FILE } from "./approvals";
import { runCheck } from "./check";
import { gitSource, repoRoot, resolveCommit } from "./git";
import { escapeMarkdown, renderAnnotations, renderMarkdown, renderText } from "./summary";
import { SchemaCompatError } from "./types";

export const ExitCode = { Passed: 0, Failed: 1, Error: 2 } as const;
export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

export interface MainIo {
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const USAGE = `Usage: schema-compat --base <ref> [--approvals <path>]

Compares every apps/*/core/schema.graphql in the working tree with the same file at
<ref> and fails on breaking changes not approved in the approvals file.

  --base <ref>        Git ref to compare against, e.g. origin/develop (required)
  --approvals <path>  Repo-relative approvals file (default: ${APPROVALS_FILE})
`;

async function appendSummary(io: MainIo, markdown: string): Promise<void> {
  const file = io.env["GITHUB_STEP_SUMMARY"];
  if (file !== undefined && file !== "") await appendFile(file, markdown);
}

export async function main(argv: readonly string[], io: MainIo): Promise<ExitCode> {
  let base: string | undefined;
  let approvalsFile: string;
  try {
    const { values } = parseArgs({
      args: [...argv],
      options: {
        base: { type: "string" },
        approvals: { type: "string", default: APPROVALS_FILE },
        help: { type: "boolean", default: false },
      },
      strict: true,
      allowPositionals: false,
    });
    if (values.help) {
      io.stdout(USAGE);
      return ExitCode.Passed;
    }
    base = values.base;
    approvalsFile = values.approvals;
  } catch (cause) {
    io.stderr(`${cause instanceof Error ? cause.message : String(cause)}\n\n${USAGE}`);
    return ExitCode.Error;
  }
  if (base === undefined || base === "") {
    io.stderr(`--base is required\n\n${USAGE}`);
    return ExitCode.Error;
  }
  if (approvalsFile === "") {
    io.stderr(`--approvals must not be empty\n\n${USAGE}`);
    return ExitCode.Error;
  }

  const inActions = io.env["GITHUB_ACTIONS"] === "true";
  try {
    const root = await repoRoot(io.cwd);
    const commit = await resolveCommit(root, base);
    const result = await runCheck(gitSource(root, commit), approvalsFile);

    io.stdout(renderText(result));
    if (inActions)
      io.stdout(
        renderAnnotations(result)
          .map((line) => `${line}\n`)
          .join(""),
      );
    await appendSummary(io, renderMarkdown(result, { baseRef: base, approvalsFile }));
    return result.passed ? ExitCode.Passed : ExitCode.Failed;
  } catch (cause) {
    if (!(cause instanceof SchemaCompatError)) throw cause;
    io.stderr(`schema-compat: ${cause.message}\n`);
    await appendSummary(
      io,
      `## GraphQL schema compatibility\n\n**Error.** ${escapeMarkdown(cause.message)}\n`,
    );
    return ExitCode.Error;
  }
}
