import { describe, expect, it } from "vitest";
import {
  BASE_SCHEMA_INVALID,
  compareSchemas,
  parseSchema,
  SCHEMA_DELETED,
  UNREACHABLE_REASON,
} from "./compare";
import type { Level, ProductReport } from "./types";

const FILE = "apps/acme/core/schema.graphql";

/** A trimmed copy of the habitual schema's shapes: custom scalars, `@oneOf`, enums. */
const BASE = `
"""A date-time string at UTC."""
scalar DateTime
scalar JSONObject

enum HabitColor { blue lime }

"""A habit the signed-in user is tracking — 0 = Sunday … 6 = Saturday."""
type Habit {
  id: String!
  name: String!
  color: HabitColor!
  createdAt: DateTime!
  legacy: String @deprecated(reason: "Use name")
}

input SendSmsTemplateInput { name: String! parameters: JSONObject }
input SendSmsBodyInput @oneOf { text: String template: SendSmsTemplateInput }

type Query {
  habits(limit: Int): [Habit!]!
  habit(id: String!): Habit
}

type Mutation {
  sendSms(body: SendSmsBodyInput!): Boolean!
}
`;

function compare(base: string | null, head: string | null): Promise<ProductReport> {
  return compareSchemas({ product: "acme", file: FILE, base, head });
}

function levels(report: ProductReport): Record<string, Level> {
  return Object.fromEntries(report.changes.map((c) => [`${c.type} ${c.path ?? ""}`, c.level]));
}

function withHead(edit: (sdl: string) => string): Promise<ProductReport> {
  const head = edit(BASE);
  expect(head).not.toBe(BASE);
  return compare(BASE, head);
}

describe("compareSchemas — non-breaking", () => {
  it("reports an identical schema as unchanged", async () => {
    const report = await compare(BASE, BASE);
    expect(report).toMatchObject({ status: "unchanged", changes: [], error: null });
  });

  it("passes an added nullable field", async () => {
    const report = await withHead((s) =>
      s.replace("  name: String!\n", "  name: String!\n  note: String\n"),
    );
    expect(levels(report)).toEqual({ "FIELD_ADDED Habit.note": "NON_BREAKING" });
  });

  it("passes a new query", async () => {
    const report = await withHead((s) =>
      s.replace("  habit(id: String!): Habit\n", "  habit(id: String!): Habit\n  count: Int!\n"),
    );
    expect(levels(report)).toEqual({ "FIELD_ADDED Query.count": "NON_BREAKING" });
  });

  it("passes an added optional argument", async () => {
    const report = await withHead((s) =>
      s.replace("habits(limit: Int)", "habits(limit: Int, after: String)"),
    );
    expect(levels(report)).toEqual({ "FIELD_ARGUMENT_ADDED Query.habits.after": "NON_BREAKING" });
  });

  it("treats description changes, including unicode, as non-breaking", async () => {
    const report = await withHead((s) => s.replace("0 = Sunday … 6 = Saturday", "日曜日 = 0 — 🗓️"));
    expect(report.changes.map((c) => c.level)).toEqual(["NON_BREAKING"]);
    expect(report.changes[0]?.message).toContain("日曜日 = 0 — 🗓️");
  });
});

describe("compareSchemas — breaking", () => {
  it("flags a removed field", async () => {
    const report = await withHead((s) => s.replace("  habit(id: String!): Habit\n", ""));
    expect(levels(report)).toEqual({ "FIELD_REMOVED Query.habit": "BREAKING" });
    expect(report.changes[0]?.message).toBe("Object field 'Query.habit' was removed");
  });

  it("flags a renamed field as a removal plus an addition", async () => {
    const report = await withHead((s) => s.replace("  name: String!", "  title: String!"));
    expect(levels(report)).toEqual({
      "FIELD_REMOVED Habit.name": "BREAKING",
      "FIELD_ADDED Habit.title": "NON_BREAKING",
    });
  });

  it("flags a changed field type", async () => {
    const report = await withHead((s) =>
      s.replace("  createdAt: DateTime!", "  createdAt: String!"),
    );
    expect(levels(report)).toEqual({ "FIELD_TYPE_CHANGED Habit.createdAt": "BREAKING" });
  });

  it("flags an optional argument made required", async () => {
    const report = await withHead((s) => s.replace("habits(limit: Int)", "habits(limit: Int!)"));
    expect(levels(report)).toEqual({
      "FIELD_ARGUMENT_TYPE_CHANGED Query.habits.limit": "BREAKING",
    });
  });

  it("flags a new required argument", async () => {
    const report = await withHead((s) =>
      s.replace("habit(id: String!)", "habit(id: String!, v: Int!)"),
    );
    expect(levels(report)).toEqual({ "FIELD_ARGUMENT_ADDED Query.habit.v": "BREAKING" });
  });

  it("flags a removed enum value", async () => {
    const report = await withHead((s) => s.replace("{ blue lime }", "{ blue }"));
    expect(levels(report)).toEqual({ "ENUM_VALUE_REMOVED HabitColor.lime": "BREAKING" });
  });

  it("flags a removed @oneOf member", async () => {
    const report = await withHead((s) => s.replace(" template: SendSmsTemplateInput", ""));
    expect(levels(report)).toEqual({ "INPUT_FIELD_REMOVED SendSmsBodyInput.template": "BREAKING" });
  });

  it("flags a removed custom scalar that is still referenced elsewhere as a type change", async () => {
    const report = await withHead((s) =>
      s.replace("scalar JSONObject\n", "").replace("parameters: JSONObject", "parameters: String"),
    );
    expect(levels(report)).toMatchObject({
      "TYPE_REMOVED JSONObject": "BREAKING",
      "INPUT_FIELD_TYPE_CHANGED SendSmsTemplateInput.parameters": "BREAKING",
    });
  });

  it("still flags removal of a deprecated field — deprecation is not approval", async () => {
    const report = await withHead((s) =>
      s.replace('  legacy: String @deprecated(reason: "Use name")\n', ""),
    );
    expect(levels(report)).toEqual({ "FIELD_REMOVED Habit.legacy": "BREAKING" });
  });

  it("keeps every change when breaking and non-breaking changes are combined", async () => {
    const report = await withHead((s) =>
      s
        .replace("  name: String!\n", "  note: String\n")
        .replace("{ blue lime }", "{ blue lime pink }"),
    );
    expect(levels(report)).toEqual({
      "FIELD_REMOVED Habit.name": "BREAKING",
      "FIELD_ADDED Habit.note": "NON_BREAKING",
      "ENUM_VALUE_ADDED HabitColor.pink": "DANGEROUS",
    });
    expect(report.status).toBe("changed");
  });
});

describe("compareSchemas — dangerous and unreachable", () => {
  it("reports an added enum value as dangerous, not breaking", async () => {
    const report = await withHead((s) => s.replace("{ blue lime }", "{ blue lime pink }"));
    expect(levels(report)).toEqual({ "ENUM_VALUE_ADDED HabitColor.pink": "DANGEROUS" });
  });

  it("reports a changed argument default as dangerous", async () => {
    const report = await withHead((s) =>
      s.replace("habits(limit: Int)", "habits(limit: Int = 10)"),
    );
    expect(Object.values(levels(report))).toEqual(["DANGEROUS"]);
  });

  it("downgrades breaks in unreachable types but keeps the real message", async () => {
    const base = `${BASE}\ntype Orphan { a: Int }`;
    const report = await compare(base, `${BASE}\ntype Orphan { b: Int }`);
    const removed = report.changes.find((c) => c.type === "FIELD_REMOVED");
    expect(removed).toEqual({
      type: "FIELD_REMOVED",
      path: "Orphan.a",
      message: "Object field 'Orphan.a' was removed",
      level: "NON_BREAKING",
      reason: UNREACHABLE_REASON,
    });
  });
});

const unionSchema = (members: string): string =>
  `type A { a: Int }\ntype B { b: Int }\ntype C { c: Int }\nunion Result = ${members}\n` +
  "type Query { result: Result a: A b: B c: C }";

const interfaceSchema = (implementsClause: string): string =>
  `interface I { x: Int }\ninterface J { x: Int }\ninterface K { x: Int }\n` +
  `type T ${implementsClause} { x: Int }\ntype Query { t: T i: I j: J k: K }`;

describe("compareSchemas — change identity", () => {
  it("gives each removed union member its own path", async () => {
    const report = await compare(
      unionSchema("A | B | C"),
      `${unionSchema("A | D")}\ntype D { d: Int }`,
    );
    expect(levels(report)).toMatchObject({
      "UNION_MEMBER_REMOVED Result.B": "BREAKING",
      "UNION_MEMBER_REMOVED Result.C": "BREAKING",
      "UNION_MEMBER_ADDED Result.D": "DANGEROUS",
    });
  });

  it("gives each removed interface its own path", async () => {
    const report = await compare(
      interfaceSchema("implements I & J"),
      interfaceSchema("implements K"),
    );
    expect(levels(report)).toEqual({
      "OBJECT_TYPE_INTERFACE_REMOVED T.I": "BREAKING",
      "OBJECT_TYPE_INTERFACE_REMOVED T.J": "BREAKING",
      "OBJECT_TYPE_INTERFACE_ADDED T.K": "DANGEROUS",
    });
  });

  it("gives directive locations and added directive arguments their own paths", async () => {
    const report = await compare(
      "directive @d(a: Int) on FIELD | QUERY | MUTATION\ntype Query { a: Int }",
      "directive @d(a: Int, b: Int!, c: Int) on FIELD | SUBSCRIPTION\ntype Query { a: Int }",
    );
    expect(levels(report)).toMatchObject({
      "DIRECTIVE_LOCATION_REMOVED @d.QUERY": "BREAKING",
      "DIRECTIVE_LOCATION_REMOVED @d.MUTATION": "BREAKING",
      "DIRECTIVE_LOCATION_ADDED @d.SUBSCRIPTION": "NON_BREAKING",
      "DIRECTIVE_ARGUMENT_ADDED @d.b": "BREAKING",
      "DIRECTIVE_ARGUMENT_ADDED @d.c": "NON_BREAKING",
    });
  });

  it("suffixes any remaining collision so no two changes share a type and path", async () => {
    const tag = "directive @tag(name: String) repeatable on FIELD_DEFINITION\n";
    const report = await compare(
      `${tag}type Query { a: Int @tag(name: "x") @tag(name: "y") }`,
      `${tag}type Query { a: Int }`,
    );
    expect(report.changes.map((c) => c.path)).toEqual(["Query.a.@tag", "Query.a.@tag#2"]);
  });

  it("never repeats a type and path, across a diff touching every kind of definition", async () => {
    const base = `${BASE}
      directive @d(a: Int) on FIELD | QUERY
      interface I { x: Int } interface J { x: Int }
      type T implements I & J { x: Int }
      union U = T | Habit
      extend type Query { t: T u: U i: I j: J }`;
    const head = `${BASE.replace("{ blue lime }", "{ blue }").replace("  name: String!\n", "")}
      directive @d(a: Int, b: Int!) on FIELD
      interface I { x: Int } interface J { x: Int }
      type T { x: Int }
      union U = Habit
      extend type Query { t: T u: U i: I j: J }`;
    const keys = (await compare(base, head)).changes.map((c) => `${c.type} ${c.path}`);
    expect(keys.length).toBeGreaterThan(5);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("compareSchemas — directives are never 'unreachable'", () => {
  const withDirectives = (directives: string) => `${directives}\n${BASE}`;

  it.each([
    [
      "a removed directive",
      "directive @cached(ttl: Int) on FIELD",
      "",
      "DIRECTIVE_REMOVED @cached",
    ],
    [
      "a removed directive location",
      "directive @cached on FIELD | QUERY",
      "directive @cached on FIELD",
      "DIRECTIVE_LOCATION_REMOVED @cached.QUERY",
    ],
    [
      "a required directive argument",
      "directive @cached on FIELD",
      "directive @cached(ttl: Int!) on FIELD",
      "DIRECTIVE_ARGUMENT_ADDED @cached.ttl",
    ],
    [
      "a removed directive argument",
      "directive @cached(ttl: Int) on FIELD",
      "directive @cached on FIELD",
      "DIRECTIVE_ARGUMENT_REMOVED @cached.ttl",
    ],
  ])("keeps %s breaking", async (_, base, head, key) => {
    const report = await compare(withDirectives(base), withDirectives(head));
    expect(levels(report)).toEqual({ [key]: "BREAKING" });
    expect(report.changes[0]?.reason).not.toBe(UNREACHABLE_REASON);
  });

  it("still downgrades a removed type that no root field reaches", async () => {
    const report = await compare(`${BASE}\ntype Orphan { a: Int }`, BASE);
    expect(report.changes).toMatchObject([
      {
        type: "TYPE_REMOVED",
        path: "Orphan",
        level: "NON_BREAKING",
        reason: UNREACHABLE_REASON,
      },
    ]);
  });
});

/**
 * Types no root field returns but a client can still use. Each case would have
 * been downgraded to non-breaking by Inspector's `safeUnreachable`.
 */
describe("compareSchemas — reachability beyond root fields", () => {
  const directiveTypes = `
    enum CachePolicy { PUBLIC PRIVATE }
    input CacheHint { policy: CachePolicy! scope: CacheScope }
    input CacheScope { region: String }
    directive @cached(policy: CachePolicy, hint: CacheHint) on FIELD | QUERY
  `;

  it.each([
    [
      "an enum value removed from an executable directive's argument type",
      (s: string) => s.replace("{ PUBLIC PRIVATE }", "{ PUBLIC }"),
      "ENUM_VALUE_REMOVED CachePolicy.PRIVATE",
    ],
    [
      "an input field removed from an executable directive's argument type",
      (s: string) => s.replace(" scope: CacheScope", ""),
      "INPUT_FIELD_REMOVED CacheHint.scope",
    ],
    [
      "a required input field added to an executable directive's argument type",
      (s: string) => s.replace("policy: CachePolicy! ", "policy: CachePolicy! ttl: Int! "),
      "INPUT_FIELD_ADDED CacheHint.ttl",
    ],
    [
      "a field removed from an input nested inside a directive's argument type",
      (s: string) => s.replace("{ region: String }", "{ zone: String }"),
      "INPUT_FIELD_REMOVED CacheScope.region",
    ],
  ])("keeps %s breaking", async (_, edit, key) => {
    const base = `${directiveTypes}
${BASE}`;
    const report = await compare(base, edit(base));
    expect(levels(report)).toMatchObject({ [key]: "BREAKING" });
  });

  it("treats type-system directive arguments as reachable too (fail closed)", async () => {
    const base = `enum Scope { A B }
directive @auth(scope: Scope) on FIELD_DEFINITION
${BASE}`;
    const report = await compare(base, base.replace("{ A B }", "{ A }"));
    expect(levels(report)).toEqual({ "ENUM_VALUE_REMOVED Scope.B": "BREAKING" });
  });

  it("keeps breaks in an interface that a reachable object implements", async () => {
    const schema = (nodeFields: string) =>
      `interface Node { ${nodeFields} }\n` +
      BASE.replace("type Habit {", "type Habit implements Node {").replace(
        "  id: String!\n",
        "  id: String!\n  extra: Int\n",
      );
    const report = await compare(schema("id: String! extra: Int"), schema("id: String!"));
    expect(levels(report)).toEqual({ "FIELD_REMOVED Node.extra": "BREAKING" });
  });

  it("keeps breaks in a union that contains a reachable object", async () => {
    const schema = (members: string) =>
      `type Other { o: Int }
union SearchResult = ${members}
${BASE}`;
    const report = await compare(schema("Habit | Other"), schema("Other"));
    expect(levels(report)).toEqual({ "UNION_MEMBER_REMOVED SearchResult.Habit": "BREAKING" });
  });

  it("keeps breaks in an object that only implements a reachable interface", async () => {
    const schema = (fields: string) =>
      `interface Node { id: String! }
type Widget implements Node { id: String! ${fields} }
` + BASE.replace("  habit(id: String!): Habit\n", "  habit(id: String!): Habit\n  node: Node\n");
    const report = await compare(schema("size: Int"), schema(""));
    expect(levels(report)).toEqual({ "FIELD_REMOVED Widget.size": "BREAKING" });
  });

  it("still downgrades a type that is truly unreachable", async () => {
    const orphan = "input Orphan { a: Int }\nenum Lonely { X Y }";
    const report = await compare(
      `${orphan}
${BASE}`,
      `input Orphan { b: Int }
enum Lonely { X }
${BASE}`,
    );
    expect(
      new Set(report.changes.filter((c) => c.type.endsWith("_REMOVED")).map((c) => c.level)),
    ).toEqual(new Set(["NON_BREAKING"]));
  });
});

describe("compareSchemas — presence and validity", () => {
  it("reports a schema missing on the base as new, with no changes", async () => {
    expect(await compare(null, BASE)).toMatchObject({ status: "new", changes: [], error: null });
  });

  it("reports a deleted schema as one breaking change", async () => {
    const report = await compare(BASE, null);
    expect(report.status).toBe("deleted");
    expect(report.changes).toMatchObject([{ type: SCHEMA_DELETED, path: null, level: "BREAKING" }]);
  });

  it("rejects a call with neither side present", async () => {
    await expect(compare(null, null)).rejects.toThrow(/neither side/);
  });

  it.each([
    ["an empty file", ""],
    ["whitespace only", "  \n\t\n"],
    ["a syntax error", "type Query { habits: [Habit!]! "],
    ["only directive definitions", "directive @cached(ttl: Int) on FIELD_DEFINITION"],
    ["an unknown type reference", "type Query { a: Missing }"],
  ])("reports %s on the head as invalid", async (_, head) => {
    const report = await compare(BASE, head);
    expect(report.status).toBe("invalid");
    expect(report.changes).toEqual([]);
    expect(report.error).toBeTruthy();
  });

  it("reports an invalid new schema as invalid, not new", async () => {
    expect((await compare(null, "type Query {")).status).toBe("invalid");
  });

  it("turns an unparseable base into one approvable breaking change", async () => {
    const report = await compare("type Query {", BASE);
    expect(report.status).toBe("changed");
    expect(report.changes).toMatchObject([{ type: BASE_SCHEMA_INVALID, level: "BREAKING" }]);
  });

  it("reports a deleted schema even when the base was unparseable", async () => {
    expect((await compare("type Query {", null)).status).toBe("deleted");
  });

  it("never echoes source lines into the error", () => {
    const parsed = parseSchema("type Query {\n  secret: String\n  oops(\n}");
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).not.toContain("secret");
  });

  it("handles a large schema", async () => {
    const fields = Array.from({ length: 3000 }, (_, i) => `  f${i}: String`).join("\n");
    const base = `type Query {\n${fields}\n}`;
    const report = await compare(base, base.replace("  f1500: String\n", ""));
    expect(levels(report)).toEqual({ "FIELD_REMOVED Query.f1500": "BREAKING" });
  });
});
