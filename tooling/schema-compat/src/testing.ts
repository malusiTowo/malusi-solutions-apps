import type { Approval } from "./approvals";
import type { SchemaSource } from "./check";

type Files = Readonly<Record<string, string>>;

function read(files: Files, file: string): Promise<string | null> {
  return Promise.resolve(Object.hasOwn(files, file) ? (files[file] ?? null) : null);
}

/** An in-memory `SchemaSource`: each side is a map of repo-relative path to contents. */
export function memorySource(base: Files, head: Files): SchemaSource {
  return {
    listBase: () => Promise.resolve(Object.keys(base).filter((f) => f.startsWith("apps/"))),
    listHead: () => Promise.resolve(Object.keys(head).filter((f) => f.startsWith("apps/"))),
    readBase: (file) => read(base, file),
    readHead: (file) => read(head, file),
  };
}

export function approvalsJson(approvals: readonly Approval[]): string {
  return JSON.stringify({ approvals }, null, 2);
}

export const schemaPath = (product: string): string => `apps/${product}/core/schema.graphql`;

export const SCHEMA = `type Query {
  habits: [String!]!
  habit(id: String!): String
}
`;
