import { describe, expect, it } from "vitest";
import {
  approvalTemplate,
  approves,
  freshApprovals,
  parseApprovals,
  readBaseApprovals,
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

const merged = (...approvals: Approval[]) => ({ valid: true as const, approvals });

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
        '  - approvals[1]."pth": unknown key (expected product, type, path, reason)',
        "  - approvals[1].product: must be a non-empty string",
        "  - approvals[1].type: must be an upper-case change type such as FIELD_REMOVED",
        "  - approvals[1].reason: must explain why the break is acceptable",
        "  - approvals[2]: must be an object",
      ].join("\n"),
    );
  });

  it("rejects an exact copy of an entry", () => {
    const text = JSON.stringify({ approvals: [approval, { ...approval }] });
    expect(() => parseApprovals(text, "f")).toThrow("approvals[1]: exact copy of approvals[0]");
  });

  it("accepts two entries for one target with different reasons (a re-approval)", () => {
    const again = { ...approval, reason: "Removed again after the v2 migration." };
    expect(parseApprovals(JSON.stringify({ approvals: [approval, again] }), "f")).toEqual([
      approval,
      again,
    ]);
  });

  it("rejects a duplicate key inside an entry, which JSON.parse would silently resolve", () => {
    const text = `{ "approvals": [{ "product": "habitual", "type": "FIELD_REMOVED",
      "path": "Query.habit", "path": "Query.habits", "reason": "x" }] }`;
    expect(() => parseApprovals(text, "f")).toThrow('line 2: duplicate key "path"');
  });

  it("detects duplicate keys written with different escapes", () => {
    const text = String.raw`{ "approvals": [], "approvals": [] }`;
    expect(() => parseApprovals(text, "f")).toThrow('duplicate key "approvals"');
  });

  it("does not mistake equal keys in sibling objects, or string values, for duplicates", () => {
    const text = JSON.stringify({
      approvals: [approval, { ...approval, path: "path", reason: "path" }],
    });
    expect(parseApprovals(text, "f")).toHaveLength(2);
  });

  it("keeps untrusted key names on one line in errors", () => {
    const text = JSON.stringify({ approvals: [], "x\n::error::injected": 1 });
    expect(() => parseApprovals(text, "f")).toThrow('"x\\n::error::injected": unknown key');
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
    expect(freshApprovals([approval, added], merged(approval), "f")).toEqual([added]);
  });

  it("treats an already-merged approval as stale", () => {
    expect(freshApprovals([approval], merged(approval), "f")).toEqual([]);
  });

  it("accepts a re-approval with a new reason", () => {
    const again = { ...approval, reason: "Removed again after the v2 migration." };
    expect(freshApprovals([again], merged(approval), "f")).toEqual([again]);
  });

  it("allows a re-approval next to the merged original", () => {
    const again = { ...approval, reason: "Removed again after the v2 migration." };
    expect(freshApprovals([approval, again], merged(approval), "f")).toEqual([again]);
  });

  it("rejects two entries added in this PR for the same target", () => {
    const again = { ...approval, reason: "Another reason." };
    expect(() => freshApprovals([approval, again], merged(), "f")).toThrow(
      "f adds more than one approval for habitual FIELD_REMOVED Query.habit in this PR",
    );
  });

  it("rejects two added entries for one target while the base file is malformed", () => {
    const base = readBaseApprovals("{ broken", "b");
    const again = { ...approval, reason: "Another reason." };
    expect(() => freshApprovals([approval, again], base, "f")).toThrow(/more than one approval/);
  });

  it("does not let an omitted path collide with a present one", () => {
    const { path: _, ...pathless } = approval;
    expect(freshApprovals([pathless], merged(approval), "f")).toEqual([pathless]);
  });
});

describe("readBaseApprovals", () => {
  it("treats a missing file as no approvals", () => {
    expect(readBaseApprovals(null, "f")).toEqual({ valid: true, approvals: [] });
  });

  it("reads a valid file exactly", () => {
    expect(readBaseApprovals(JSON.stringify({ approvals: [approval] }), "f")).toEqual({
      valid: true,
      approvals: [approval],
    });
  });

  it.each([
    ["invalid JSON", `{ "approvals": [${JSON.stringify(approval)}`],
    ["an invalid entry", JSON.stringify({ approvals: [approval, { product: 1 }] })],
    ["a duplicate key", `{ "approvals": [], "approvals": [${JSON.stringify(approval)}] }`],
  ])("does not throw on %s, and still treats its entries as stale", (_, text) => {
    const base = readBaseApprovals(text, "f");
    expect(base.valid).toBe(false);
    if (!base.valid) expect(base.error).toMatch(/^f is /);
    expect(freshApprovals([approval], base, "f")).toEqual([]);
  });

  it("lets a genuinely new entry through a malformed base", () => {
    const base = readBaseApprovals(`{ "approvals": [${JSON.stringify(approval)}`, "f");
    const added = { ...approval, path: "Query.habits", reason: "New break, new reason." };
    expect(freshApprovals([added], base, "f")).toEqual([added]);
  });

  it("matches a malformed base's values after JSON unescaping and trimming", () => {
    const text = String.raw`{ "approvals": [{ "product": "habitual", "type": "FIELD_REMOVED", "path": "Query.habit", "reason": "  No released client queries it (checked v1.4+). " }`;
    expect(freshApprovals([approval], readBaseApprovals(text, "f"), "f")).toEqual([]);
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
