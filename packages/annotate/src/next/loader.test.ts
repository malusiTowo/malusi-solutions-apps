import { afterEach, describe, expect, it, vi } from "vitest";
import loader from "./loader.cjs";

function runLoader(source: string, resourcePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const context = {
      resourcePath,
      getOptions: () => ({ root: "/repo" }),
      async: () => (error: Error | null, content?: string) =>
        error ? reject(error) : resolve(content ?? ""),
    };
    loader.call(context, source);
  });
}

const PAGE = `import type { ReactNode } from "react";
import { Card } from "@repo/ui";

export default function Page({ children }: { children: ReactNode }) {
  const label = "Save" satisfies string;
  return (
    <main className="p-4">
      <Card>{children}</Card>
      <button type="button">{label as string}</button>
    </main>
  );
}
`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Next.js source-tagging loader", () => {
  it("tags host elements and leaves TypeScript for SWC", async () => {
    const out = await runLoader(PAGE, "/repo/apps/demo/api/src/app/page.tsx");
    expect(out).toContain(`<main data-source="apps/demo/api/src/app/page.tsx:7" className="p-4">`);
    expect(out).toContain(`<button data-source="apps/demo/api/src/app/page.tsx:9" type="button">`);
    expect(out).toContain("<Card>");
    expect(out).toContain("satisfies string");
    expect(out).toContain('import type { ReactNode } from "react";');
  });

  it("keeps line numbers aligned with the original file", async () => {
    const out = await runLoader(PAGE, "/repo/apps/demo/api/src/app/page.tsx");
    const lines = out.split("\n");
    expect(lines.findIndex((line) => line.includes("<main"))).toBe(6);
  });

  it("passes source through untouched in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const out = await runLoader(PAGE, "/repo/apps/demo/api/src/app/page.tsx");
    expect(out).toBe(PAGE);
  });

  it("passes source through untouched on Vercel", async () => {
    vi.stubEnv("VERCEL", "1");
    expect(await runLoader(PAGE, "/repo/apps/demo/api/src/app/page.tsx")).toBe(PAGE);
  });

  it("handles plain JSX files", async () => {
    const out = await runLoader(
      `export const A = () => <div />;\n`,
      "/repo/apps/demo/api/src/a.jsx",
    );
    expect(out).toContain(`<div data-source="apps/demo/api/src/a.jsx:1" />`);
  });

  it("reports syntax errors instead of swallowing them", async () => {
    await expect(runLoader(`const x = <div`, "/repo/apps/demo/api/src/bad.tsx")).rejects.toThrow();
  });
});
