import { transformSync } from "@babel/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import plugin from "./plugin.cjs";

const ROOT = "/repo";

function transform(
  code: string,
  options: {
    filename?: string;
    isDev?: boolean | undefined;
    elements?: "host" | "all";
    caller?: boolean;
  } = {},
): string {
  const result = transformSync(code, {
    filename: options.filename ?? `${ROOT}/apps/demo/mobile/src/app/index.tsx`,
    babelrc: false,
    configFile: false,
    ...(options.caller === false
      ? {}
      : { caller: { name: "test", isDev: "isDev" in options ? options.isDev : true } as never }),
    plugins: [
      ["@babel/plugin-syntax-typescript", { isTSX: true }],
      [plugin, { root: ROOT, ...(options.elements ? { elements: options.elements } : {}) }],
    ],
  });
  return result?.code ?? "";
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("data-source Babel plugin", () => {
  it("stamps a repo-relative file:line on JSX elements in development", () => {
    const out = transform(`const a = (\n  <View>\n    <Text>Hi</Text>\n  </View>\n);`);
    expect(out).toContain(`<View data-source="apps/demo/mobile/src/app/index.tsx:2">`);
    expect(out).toContain(`<Text data-source="apps/demo/mobile/src/app/index.tsx:3">`);
  });

  it("adds nothing when NODE_ENV is production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(transform(`<View />`)).not.toContain("data-source");
  });

  it("adds nothing when BABEL_ENV is production or on Vercel", () => {
    vi.stubEnv("BABEL_ENV", "production");
    expect(transform(`<View />`)).not.toContain("data-source");
    vi.unstubAllEnvs();
    vi.stubEnv("VERCEL", "1");
    expect(transform(`<View />`)).not.toContain("data-source");
  });

  it("adds nothing for a release (non-dev) Metro build", () => {
    expect(transform(`<View />`, { isDev: false })).not.toContain("data-source");
  });

  it("fails closed for callers that do not declare a dev build", () => {
    expect(transform(`<View />`, { caller: false })).not.toContain("data-source");
    expect(transform(`<View />`, { isDev: undefined })).not.toContain("data-source");
  });

  it("tags only host elements in host mode (the Next.js transform)", () => {
    const out = transform(`<main><Card><svg><path /></svg></Card></main>`, { elements: "host" });
    expect(out).toMatch(/<main data-source=/);
    expect(out).toMatch(/<svg data-source=/);
    expect(out).toMatch(/<path data-source=/);
    expect(out).toContain("<Card>");
  });

  it("skips fragments, providers and React built-ins", () => {
    const out = transform(
      `<><Fragment><React.Fragment><Ctx.Provider value={1}><AuthProvider><Suspense><View /></Suspense></AuthProvider></Ctx.Provider></React.Fragment></Fragment></>`,
    );
    expect(out.match(/data-source/g)).toHaveLength(1);
    expect(out).toMatch(/<View data-source=/);
  });

  it("inserts the attribute first, so explicit or spread values win", () => {
    const out = transform(`<View {...props} testID="x" />`);
    expect(out).toMatch(/<View data-source="[^"]+" \{\.\.\.props\} testID="x" \/>/);
    const explicit = transform(`<View data-source="custom.tsx:1" />`);
    expect(explicit.match(/data-source/g)).toHaveLength(1);
    expect(explicit).toContain(`data-source="custom.tsx:1"`);
  });

  it("never tags dependencies or files outside the root", () => {
    expect(transform(`<View />`, { filename: `${ROOT}/node_modules/lib/index.tsx` })).not.toContain(
      "data-source",
    );
    expect(transform(`<View />`, { filename: "/elsewhere/file.tsx" })).not.toContain("data-source");
  });

  it("keeps route groups and dynamic segments in the path", () => {
    const out = transform(`<View />`, {
      filename: `${ROOT}/apps/demo/mobile/src/app/(tabs)/[id].tsx`,
    });
    expect(out).toContain(`data-source="apps/demo/mobile/src/app/(tabs)/[id].tsx:1"`);
  });
});
