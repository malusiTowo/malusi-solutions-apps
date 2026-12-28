import { describe, expect, it } from "vitest";
import {
  approvalTemplate,
  approves,
  freshApprovals,
  parseApprovals,
  type Approval,
} from "./approvals";
import type { SchemaChange } from "./types";

const removal: SchemaChange = {
  type: "FIELD_REMOVED",
  path: "Query.habit",
  message: "Object field 'Query.habit' was removed",
  level: "BREAKING",
  reason: null,
};

const approval: Approval = {
  product: "habitual",
  type: "FIELD_REMOVED",
  path: "Query.habit",
  reason: "No released client queries it (checked v1.4+).",
};

describe("parseApprovals", () => {
  it("parses a valid file", () => {
    expect(parseApprovals(JSON.stringify({ approvals: [approval] }), "f")).toEqual([approval]);
  });

  it("accepts an entry without a path", () => {
    const { path: _, ...pathless } = approval;
    expect(parseApprovals(JSON.stringify({ approvals: [pathless] }), "f")).toEqual([pathless]);
  });

  it("rejects invalid JSON instead of treating it as empty", () => {
    expect(() => parseApprovals('{ "approvals": [', "the file")).toThrow(
      /the file is not valid JSON/,
    );
  });

  it.each([
    ["a top-level array", [approval]],
    ["a missing approvals key", {}],
    ["an unknown top-level key", { approvals: [], extra: true }],
    ["an unknown entry key (typo)", { approvals: [{ ...approval, pth: "Query.habit" }] }],
    ["an empty reason", { approvals: [{ ...approval, reason: "" }] }],
    ["a whitespace reason", { approvals: [{ ...approval, reason: "   " }] }],
    ["a missing reason", { approvals: [{ product: "habitual", type: "FIELD_REMOVED" }] }],
    ["a lower-case type", { approvals: [{ ...approval, type: "field_removed" }] }],
    ["an empty product", { approvals: [{ ...approval, product: "" }] }],
    ["an empty path", { approvals: [{ ...approval, path: "" }] }],
    ["a non-string reason", { approvals: [{ ...approval, reason: 1 }] }],
  ])("rejects %s", (_, value) => {
    expect(() => parseApprovals(JSON.stringify(value), "f")).toThrow(/f is malformed/);
  });

  it("reports every problem at once, located by entry and key", () => {
    const text = JSON.stringify({
      approvals: [approval, { product: "", type: "x", pth: "Query.a", reason: " " }, 7],
    });
    expect(() => parseApprovals(text, "f")).toThrow(
      [
        "f is malformed:",
        "  - approvals[1].pth: unknown key (expected product, type, path, reason)",
        "  - approvals[1].product: must be a non-empty string",
        "  - approvals[1].type: must be an upper-case change type such as FIELD_REMOVED",
        "  - approvals[1].reason: must explain why the break is acceptable",
        "  - approvals[2]: must be an object",
      ].join("\n"),
    );
  });

  it("trims the reason", () => {
    const [parsed] = parseApprovals(
      JSON.stringify({ approvals: [{ ...approval, reason: "  Unused.\n" }] }),
      "f",
    );
    expect(parsed?.reason).toBe("Unused.");
  });

  it("rejects the generated template until a reason is filled in", () => {
    const template = approvalTemplate("habitual", removal);
    expect(() => parseApprovals(JSON.stringify({ approvals: [template] }), "f")).toThrow(/reason/);
  });
});

describe("approves", () => {
  it("matches on product, type and path", () => {
    expect(approves(approval, "habitual", removal)).toBe(true);
  });

  it("does not approve the same change in a different product", () => {
    expect(approves(approval, "acme", removal)).toBe(false);
  });

  it("does not approve a different change type on the same path", () => {
    expect(approves(approval, "habitual", { ...removal, type: "FIELD_TYPE_CHANGED" })).toBe(false);
  });

  it("does not approve a different path", () => {
    expect(approves(approval, "habitual", { ...removal, path: "Query.habits" })).toBe(false);
  });

  it("is case-sensitive", () => {
    expect(approves({ ...approval, product: "Habitual" }, "habitual", removal)).toBe(false);
    expect(approves({ ...approval, path: "query.habit" }, "habitual", removal)).toBe(false);
  });

  it("matches a pathless approval only to a pathless change", () => {
    const { path: _, ...pathless } = approval;
    expect(approves(pathless, "habitual", removal)).toBe(false);
    expect(approves(pathless, "habitual", { ...removal, path: null })).toBe(true);
    expect(approves(approval, "habitual", { ...removal, path: null })).toBe(false);
  });
});

describe("freshApprovals", () => {
  it("keeps only entries this PR adds", () => {
    const added = { ...approval, path: "Query.habits" };
    expect(freshApprovals([approval, added], [approval])).toEqual([added]);
  });

  it("treats an already-merged approval as stale", () => {
    expect(freshApprovals([approval], [approval])).toEqual([]);
  });

  it("accepts a re-approval with a new reason", () => {
    const again = { ...approval, reason: "Removed again after the v2 migration." };
    expect(freshApprovals([approval, again], [approval])).toEqual([again]);
  });

  it("drops duplicates within the head file", () => {
    expect(freshApprovals([approval, { ...approval }], [])).toEqual([approval]);
  });

  it("does not let an omitted path collide with a present one", () => {
    const { path: _, ...pathless } = approval;
    expect(freshApprovals([pathless], [approval])).toEqual([pathless]);
  });
});

describe("approvalTemplate", () => {
  it("omits the path for a pathless change", () => {
    expect(approvalTemplate("habitual", { ...removal, path: null })).toEqual({
      product: "habitual",
      type: "FIELD_REMOVED",
      reason: "",
    });
  });
});
