import { describe, expect, it } from "vitest";
import { APPROVALS_FILE, type Approval } from "./approvals";
import { productOf, runCheck } from "./check";
import { SCHEMA_DELETED } from "./compare";
import { approvalsJson, memorySource, SCHEMA, schemaPath } from "./testing";

const REMOVED = SCHEMA.replace("  habit(id: String!): String\n", "");
const ADDED = SCHEMA.replace("  habits: [String!]!\n", "  habits: [String!]!\n  count: Int\n");

const approval: Approval = {
  product: "habitual",
  type: "FIELD_REMOVED",
  path: "Query.habit",
  reason: "Replaced by habits(id:) in v1.3; no installed client below v1.3.",
};

const unionSchema = (members: string) =>
  `type A { a: Int }\ntype B { b: Int }\ntype C { c: Int }\nunion Result = ${members}\n` +
  "type Query { result: Result a: A b: B c: C }\n";

const unionApproval = (path: string): Approval => ({
  product: "habitual",
  type: "UNION_MEMBER_REMOVED",
  path,
  reason: "Clients never fragment on it.",
});

describe("productOf", () => {
  it.each([
    ["apps/habitual/core/schema.graphql", "habitual"],
    ["apps/my-app/core/schema.graphql", "my-app"],
    ["apps/habitual/api/schema.graphql", null],
    ["apps/habitual/core/src/schema.graphql", null],
    ["apps/a/b/core/schema.graphql", null],
    ["packages/api/core/schema.graphql", null],
    ["apps/habitual/core/schema.graphqls", null],
  ])("%s -> %s", (file, product) => {
    expect(productOf(file)).toBe(product);
  });
});

describe("runCheck", () => {
  it("passes when there are no product schemas at all", async () => {
    const result = await runCheck(memorySource({}, {}), APPROVALS_FILE);
    expect(result).toEqual({
      reports: [],
      breaking: [],
      unusedApprovals: [],
      warnings: [],
      passed: true,
    });
  });

  it("passes a non-breaking change", async () => {
    const result = await runCheck(
      memorySource({ [schemaPath("habitual")]: SCHEMA }, { [schemaPath("habitual")]: ADDED }),
      APPROVALS_FILE,
    );
    expect(result.passed).toBe(true);
    expect(result.reports[0]?.changes).toHaveLength(1);
  });

  it("fails an unapproved breaking change and names the product", async () => {
    const result = await runCheck(
      memorySource({ [schemaPath("habitual")]: SCHEMA }, { [schemaPath("habitual")]: REMOVED }),
      APPROVALS_FILE,
    );
    expect(result.passed).toBe(false);
    expect(result.breaking).toMatchObject([
      {
        product: "habitual",
        file: schemaPath("habitual"),
        change: { type: "FIELD_REMOVED", path: "Query.habit" },
        approval: null,
      },
    ]);
  });

  it("isolates products: only the changed one is reported", async () => {
    const result = await runCheck(
      memorySource(
        { [schemaPath("habitual")]: SCHEMA, [schemaPath("acme")]: SCHEMA },
        { [schemaPath("habitual")]: SCHEMA, [schemaPath("acme")]: REMOVED },
      ),
      APPROVALS_FILE,
    );
    expect(result.reports.map((r) => [r.product, r.status])).toEqual([
      ["acme", "changed"],
      ["habitual", "unchanged"],
    ]);
    expect(result.breaking.map((f) => f.product)).toEqual(["acme"]);
  });

  it("passes a new product and reports it as new", async () => {
    const result = await runCheck(
      memorySource(
        { [schemaPath("habitual")]: SCHEMA },
        {
          [schemaPath("habitual")]: SCHEMA,
          [schemaPath("acme")]: SCHEMA,
        },
      ),
      APPROVALS_FILE,
    );
    expect(result.passed).toBe(true);
    expect(result.reports.find((r) => r.product === "acme")?.status).toBe("new");
  });

  it("fails a deleted product schema unless approved", async () => {
    const base = { [schemaPath("acme")]: SCHEMA };
    const failing = await runCheck(memorySource(base, {}), APPROVALS_FILE);
    expect(failing.passed).toBe(false);
    expect(failing.breaking[0]?.change.type).toBe(SCHEMA_DELETED);

    const approved = await runCheck(
      memorySource(base, {
        [APPROVALS_FILE]: approvalsJson([
          { product: "acme", type: SCHEMA_DELETED, reason: "Product sunset; API retired." },
        ]),
      }),
      APPROVALS_FILE,
    );
    expect(approved.passed).toBe(true);
  });

  it("treats a renamed product directory as a deletion plus a new product", async () => {
    const result = await runCheck(
      memorySource({ [schemaPath("habits")]: SCHEMA }, { [schemaPath("habitual")]: SCHEMA }),
      APPROVALS_FILE,
    );
    expect(result.reports.map((r) => [r.product, r.status])).toEqual([
      ["habits", "deleted"],
      ["habitual", "new"],
    ]);
    expect(result.passed).toBe(false);
  });

  it("treats a schema moved out of the product layout as deleted", async () => {
    const result = await runCheck(
      memorySource(
        { [schemaPath("habitual")]: SCHEMA },
        { "apps/habitual/core/graphql/schema.graphql": SCHEMA },
      ),
      APPROVALS_FILE,
    );
    expect(result.reports.map((r) => [r.file, r.status])).toEqual([
      [schemaPath("habitual"), "deleted"],
    ]);
  });

  it("fails an invalid head schema even with an approval for everything", async () => {
    const result = await runCheck(
      memorySource(
        { [schemaPath("habitual")]: SCHEMA },
        { [schemaPath("habitual")]: "type Query {", [APPROVALS_FILE]: approvalsJson([approval]) },
      ),
      APPROVALS_FILE,
    );
    expect(result.passed).toBe(false);
    expect(result.reports[0]?.status).toBe("invalid");
  });

  describe("approvals", () => {
    const base = { [schemaPath("habitual")]: SCHEMA };

    it("passes a breaking change approved in this PR", async () => {
      const result = await runCheck(
        memorySource(base, {
          [schemaPath("habitual")]: REMOVED,
          [APPROVALS_FILE]: approvalsJson([approval]),
        }),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(true);
      expect(result.breaking[0]?.approval).toEqual(approval);
      expect(result.unusedApprovals).toEqual([]);
    });

    it("ignores a stale approval already merged on the base", async () => {
      const result = await runCheck(
        memorySource(
          { ...base, [APPROVALS_FILE]: approvalsJson([approval]) },
          { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: approvalsJson([approval]) },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(false);
    });

    it("does not let an approval for another product through", async () => {
      const result = await runCheck(
        memorySource(base, {
          [schemaPath("habitual")]: REMOVED,
          [APPROVALS_FILE]: approvalsJson([{ ...approval, product: "acme" }]),
        }),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(false);
      expect(result.unusedApprovals).toEqual([{ ...approval, product: "acme" }]);
    });

    it("requires every breaking change to be approved", async () => {
      const both = REMOVED.replace("habits: [String!]!", "habits: [Int!]!");
      const result = await runCheck(
        memorySource(base, {
          [schemaPath("habitual")]: both,
          [APPROVALS_FILE]: approvalsJson([approval]),
        }),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(false);
      expect(result.breaking.filter((f) => f.approval === null).map((f) => f.change.type)).toEqual([
        "FIELD_TYPE_CHANGED",
      ]);
    });

    it("errors on an approvals file with invalid JSON", async () => {
      await expect(
        runCheck(
          memorySource(base, { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: "{" }),
          APPROVALS_FILE,
        ),
      ).rejects.toThrow(/\(head\) is not valid JSON/);
    });

    it("does not let a corrupt base approvals file block the PR that repairs it", async () => {
      const result = await runCheck(
        memorySource(
          { ...base, [APPROVALS_FILE]: "nope" },
          { [schemaPath("habitual")]: SCHEMA, [APPROVALS_FILE]: approvalsJson([]) },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(true);
      expect(result.warnings).toEqual([
        expect.stringContaining(`${APPROVALS_FILE} (base) is not valid JSON`),
      ]);
    });

    it("still fails an unapproved break while the base approvals file is corrupt", async () => {
      const result = await runCheck(
        memorySource(
          { ...base, [APPROVALS_FILE]: "nope" },
          { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: approvalsJson([]) },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(false);
    });

    it("does not honour a stale approval left in a corrupt base approvals file", async () => {
      const corrupt = `${approvalsJson([approval])}\n}}`;
      const result = await runCheck(
        memorySource(
          { ...base, [APPROVALS_FILE]: corrupt },
          { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: approvalsJson([approval]) },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(false);
      expect(result.warnings).toHaveLength(1);
    });

    it("keeps the head approvals file strict", async () => {
      const duplicated = approvalsJson([approval, { ...approval }]);
      await expect(
        runCheck(
          memorySource(base, { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: duplicated }),
          APPROVALS_FILE,
        ),
      ).rejects.toThrow(/\(head\) is malformed/);
    });

    it("re-approves a change that comes back, keeping the merged entry as history", async () => {
      const again = { ...approval, reason: "Removed again; v1.2 clients are below 0.1%." };
      const result = await runCheck(
        memorySource(
          { ...base, [APPROVALS_FILE]: approvalsJson([approval]) },
          {
            [schemaPath("habitual")]: REMOVED,
            [APPROVALS_FILE]: approvalsJson([approval, again]),
          },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(true);
      expect(result.breaking[0]?.approval).toEqual(again);
    });

    it("rejects two approvals for one change added in the same PR", async () => {
      await expect(
        runCheck(
          memorySource(base, {
            [schemaPath("habitual")]: REMOVED,
            [APPROVALS_FILE]: approvalsJson([approval, { ...approval, reason: "Second." }]),
          }),
          APPROVALS_FILE,
        ),
      ).rejects.toThrow(/\(head\) adds more than one approval/);
    });

    it("spends each approval on exactly one change: two union members need two entries", async () => {
      const unionBase = { [schemaPath("habitual")]: unionSchema("A | B | C") };
      const removeBoth = (approvals: Approval[]) =>
        runCheck(
          memorySource(unionBase, {
            [schemaPath("habitual")]: unionSchema("A"),
            [APPROVALS_FILE]: approvalsJson(approvals),
          }),
          APPROVALS_FILE,
        );

      const one = await removeBoth([unionApproval("Result.B")]);
      expect(one.passed).toBe(false);
      expect(one.breaking.map((f) => [f.change.path, f.approval?.path ?? null])).toEqual([
        ["Result.B", "Result.B"],
        ["Result.C", null],
      ]);

      const parentPath = await removeBoth([unionApproval("Result")]);
      expect(parentPath.passed).toBe(false);
      expect(parentPath.unusedApprovals).toHaveLength(1);

      expect(
        (await removeBoth([unionApproval("Result.B"), unionApproval("Result.C")])).passed,
      ).toBe(true);
    });

    it("lets an approval clear an unparseable base", async () => {
      const result = await runCheck(
        memorySource(
          { [schemaPath("habitual")]: "type Query {" },
          {
            [schemaPath("habitual")]: SCHEMA,
            [APPROVALS_FILE]: approvalsJson([
              { product: "habitual", type: "BASE_SCHEMA_INVALID", reason: "Repairs a bad merge." },
            ]),
          },
        ),
        APPROVALS_FILE,
      );
      expect(result.passed).toBe(true);
    });
  });
});
