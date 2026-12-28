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
    expect(result).toEqual({ reports: [], breaking: [], unusedApprovals: [], passed: true });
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

    it("errors on a corrupt base approvals file rather than trusting every head entry", async () => {
      await expect(
        runCheck(
          memorySource(
            { ...base, [APPROVALS_FILE]: "nope" },
            { [schemaPath("habitual")]: REMOVED, [APPROVALS_FILE]: approvalsJson([approval]) },
          ),
          APPROVALS_FILE,
        ),
      ).rejects.toThrow(/\(base\) is not valid JSON/);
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
