import { describe, expect, it } from "vitest";
import { APPROVALS_FILE } from "./approvals";
import { runCheck, type CheckResult } from "./check";
import {
  codeFence,
  codeSpan,
  escapeMarkdown,
  renderAnnotations,
  renderMarkdown,
  renderText,
} from "./summary";
import { approvalsJson, memorySource, SCHEMA, schemaPath } from "./testing";

const options = {
  baseRef: "origin/develop",
  baseCommit: "0123456789abcdef0123456789abcdef01234567",
  approvalsFile: APPROVALS_FILE,
};
const HOSTILE =
  "Evil | <img src=x onerror=alert(1)> `code` [link](https://x.test) **b**\n| x | y |";

function check(base: Record<string, string>, head: Record<string, string>): Promise<CheckResult> {
  return runCheck(memorySource(base, head), APPROVALS_FILE);
}

describe("escapeMarkdown", () => {
  it("neutralises table, HTML, link and code syntax", () => {
    const escaped = escapeMarkdown(HOSTILE);
    expect(escaped).not.toMatch(/[\n<>]/);
    expect(escaped).not.toMatch(/(?<!\\)[|`[\]()*]/);
    expect(escaped).toContain("&lt;img");
  });

  it("leaves unicode intact", () => {
    expect(escapeMarkdown("日曜日 — 🗓️")).toBe("日曜日 — 🗓️");
  });
});

describe("codeFence / codeSpan", () => {
  it("outgrows any backtick run in the content", () => {
    expect(codeFence("plain")).toBe("```");
    expect(codeFence("a ```` b")).toBe("`````");
  });

  it("wraps text containing backticks without closing early", () => {
    expect(codeSpan("a`b")).toBe("``a`b``");
    expect(codeSpan("`x`")).toBe("`` `x` ``");
  });
});

describe("renderMarkdown", () => {
  it("lists every change with product and level, and passes", async () => {
    const head = SCHEMA.replace("  habits: [String!]!\n", "  habits: [String!]!\n  count: Int\n");
    const md = renderMarkdown(
      await check({ [schemaPath("habitual")]: SCHEMA }, { [schemaPath("habitual")]: head }),
      options,
    );
    expect(md).toContain(
      "Compared against `0123456789ab`, the merge base with `origin/develop`. **Passed.**",
    );
    expect(md).toContain(
      "| habitual | apps/habitual/core/schema\\.graphql | Changed | 0 | 0 | 1 |",
    );
    expect(md).toContain("#### habitual");
    expect(md).toContain("| Non-breaking | FIELD\\_ADDED | Query\\.count |");
    expect(md).not.toContain("Unapproved");
  });

  it("lists unapproved breaks with a ready-to-fill approval entry", async () => {
    const head = SCHEMA.replace("  habit(id: String!): String\n", "");
    const md = renderMarkdown(
      await check({ [schemaPath("habitual")]: SCHEMA }, { [schemaPath("habitual")]: head }),
      options,
    );
    expect(md).toContain("**Failed.**");
    expect(md).toContain("### Unapproved breaking changes");
    expect(md).toContain(`add these entries to \`${APPROVALS_FILE}\``);
    expect(md).toContain('"type": "FIELD_REMOVED",\n    "path": "Query.habit",\n    "reason": ""');
  });

  it("shows approved breaks with their reason, and unused approvals", async () => {
    const head = SCHEMA.replace("  habit(id: String!): String\n", "");
    const md = renderMarkdown(
      await check(
        { [schemaPath("habitual")]: SCHEMA },
        {
          [schemaPath("habitual")]: head,
          [APPROVALS_FILE]: approvalsJson([
            { product: "habitual", type: "FIELD_REMOVED", path: "Query.habit", reason: "Unused" },
            { product: "acme", type: "FIELD_REMOVED", reason: "Typo" },
          ]),
        },
      ),
      options,
    );
    expect(md).toContain("### Approved breaking changes");
    expect(md).toContain("| Unused |");
    expect(md).toContain("### Unused approvals");
    expect(md).toContain('"product": "acme"');
  });

  it("reports new products and invalid schemas", async () => {
    const md = renderMarkdown(
      await check(
        { [schemaPath("habitual")]: SCHEMA },
        { [schemaPath("habitual")]: "type Query {", [schemaPath("acme")]: SCHEMA },
      ),
      options,
    );
    expect(md).toContain("| acme | apps/acme/core/schema\\.graphql | New (not on base) |");
    expect(md).toContain("### Invalid schemas");
    expect(md).toContain("Syntax Error");
  });

  it("says so when there are no product schemas", async () => {
    expect(renderMarkdown(await check({}, {}), options)).toContain("No product schemas found");
  });

  it("keeps hostile descriptions inside their table cell", async () => {
    const base = `"""old"""\n${SCHEMA}`;
    const head = `"""${HOSTILE.replace(/"/g, "'")}"""\n${SCHEMA}`;
    const md = renderMarkdown(
      await check({ [schemaPath("habitual")]: base }, { [schemaPath("habitual")]: head }),
      options,
    );
    const rows = md.split("\n").filter((line) => line.startsWith("| Non-breaking"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).not.toContain("<img");
    expect(rows[0]?.split(/(?<!\\)\|/)).toHaveLength(7);
  });
});

describe("renderText", () => {
  it("marks approved breaks", async () => {
    const head = SCHEMA.replace("  habit(id: String!): String\n", "");
    const text = renderText(
      await check(
        { [schemaPath("habitual")]: SCHEMA },
        {
          [schemaPath("habitual")]: head,
          [APPROVALS_FILE]: approvalsJson([
            { product: "habitual", type: "FIELD_REMOVED", path: "Query.habit", reason: "Unused" },
          ]),
        },
      ),
    );
    expect(text).toContain("[BREAKING (approved)] FIELD_REMOVED Query.habit");
    expect(text).toContain("Schema compatibility: passed");
  });

  const LINE_START =
    /^(Product |  error: |  \[|      |No product schemas found\.$|warning: |Schema compatibility: )/;

  it("escapes a multi-line description so it cannot start a workflow command", async () => {
    const base = `"""old"""\n${SCHEMA}`;
    const head = `"""\nnew\n::error::pwned\r\n::add-mask::x\n"""\n${SCHEMA}`;
    const text = renderText(
      await check({ [schemaPath("habitual")]: base }, { [schemaPath("habitual")]: head }),
    );
    expect(text).toContain("to 'new\\n::error::pwned\\n::add-mask::x'");
    for (const line of text.trimEnd().split("\n")) expect(line).toMatch(LINE_START);
  });

  it("never lets a product name or parse error begin a line", () => {
    const text = renderText({
      reports: [
        {
          product: "::error::x",
          file: "apps/::error::x/core/schema.graphql",
          status: "invalid",
          changes: [],
          error: "Syntax Error\n::warning::y\u2028::error::q",
        },
      ],
      breaking: [],
      unusedApprovals: [],
      warnings: ["base file broken\n::error::z"],
      passed: false,
    });
    for (const line of text.trimEnd().split("\n")) expect(line).toMatch(LINE_START);
    expect(text).toContain("  error: Syntax Error\\n::warning::y\\u2028::error::q");
    expect(text).toContain("warning: base file broken\\n::error::z");
  });
});

describe("warnings", () => {
  it("appear in the summary and as annotations without failing the check", async () => {
    const result = await check(
      { [schemaPath("habitual")]: SCHEMA, [APPROVALS_FILE]: "{ broken" },
      { [schemaPath("habitual")]: SCHEMA },
    );
    expect(result.passed).toBe(true);
    expect(renderMarkdown(result, options)).toContain("### Warnings");
    expect(renderAnnotations(result)).toEqual([
      expect.stringMatching(/^::warning title=Schema compatibility::.*\(base\) is not valid JSON/),
    ]);
  });
});

describe("renderAnnotations", () => {
  it("escapes messages so they cannot start a second workflow command", async () => {
    const result: CheckResult = {
      reports: [
        {
          product: "habitual",
          file: schemaPath("habitual"),
          status: "invalid",
          changes: [],
          error: "bad\n::warning::injected 100%",
        },
      ],
      breaking: [],
      unusedApprovals: [],
      warnings: [],
      passed: false,
    };
    const [line] = renderAnnotations(result);
    expect(line).toBe(
      "::error file=apps/habitual/core/schema.graphql,title=Invalid GraphQL schema::bad%0A::warning::injected 100%25",
    );
  });

  it("escapes property separators in titles", async () => {
    const head = SCHEMA.replace("  habit(id: String!): String\n", "");
    const lines = renderAnnotations(
      await check({ [schemaPath("habitual")]: SCHEMA }, { [schemaPath("habitual")]: head }),
    );
    expect(lines).toEqual([
      "::error file=apps/habitual/core/schema.graphql,title=Unapproved breaking change (FIELD_REMOVED)::Object field 'Query.habit' was removed",
    ]);
  });

  it("warns about unused approvals", async () => {
    const lines = renderAnnotations(
      await check(
        { [schemaPath("habitual")]: SCHEMA },
        {
          [schemaPath("habitual")]: SCHEMA,
          [APPROVALS_FILE]: approvalsJson([
            { product: "habitual", type: "FIELD_REMOVED", reason: "x, y: z" },
          ]),
        },
      ),
    );
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^::warning title=Unused schema approval::\{/);
  });
});
