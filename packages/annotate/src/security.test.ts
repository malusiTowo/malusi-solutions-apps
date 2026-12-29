import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = import.meta.dirname;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.(ts|tsx|cjs)$/.test(entry.name) && !entry.name.endsWith(".test.ts") ? [path] : [];
  });
}

const read = (path: string) => readFileSync(join(SRC, path), "utf8");

describe("static safety checks", () => {
  it("never renders comments (or anything else) as HTML", () => {
    const offenders = sources(SRC)
      .filter((file) =>
        /dangerouslySetInnerHTML|\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(
          readFileSync(file, "utf8"),
        ),
      )
      .map((file) => relative(SRC, file));
    expect(offenders).toEqual([]);
  });

  it("gates both mounts on a build-time constant around a dynamic import", () => {
    // The literal `process.env.NODE_ENV` / `__DEV__` test is what lets Turbopack and
    // Metro fold the branch and drop the overlay from production bundles.
    expect(read("web/mount.tsx")).toMatch(
      /process\.env\.NODE_ENV !== "production" \? lazy\(\(\) => import\("\.\/overlay"\)\) : null/,
    );
    expect(read("native/mount.tsx")).toMatch(
      /__DEV__ \? lazy\(\(\) => import\("\.\/overlay"\)\) : null/,
    );
  });

  it("keeps the mounts free of static imports of overlay code", () => {
    for (const mount of ["web/mount.tsx", "native/mount.tsx"]) {
      const staticImports = read(mount)
        .split("\n")
        .filter((line) => /^import\s/.test(line) && !/^import type\s/.test(line));
      expect(staticImports, mount).toEqual([`import { lazy, Suspense } from "react";`]);
    }
  });

  it("keeps each bundle-scan marker inside the code it proves shipped", () => {
    const importers = sources(SRC)
      .filter((file) => readFileSync(file, "utf8").includes(`from "../overlay-marker"`))
      .map((file) => relative(SRC, file));
    expect(new Set(importers)).toEqual(new Set(["native/overlay.tsx", "web/overlay.tsx"]));
    const storeMarkerDefinitions = sources(SRC)
      .filter((file) => /repo-annotate-store/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file));
    expect(storeMarkerDefinitions).toEqual(["server/fs.ts"]);
  });

  it("keeps the core entry free of Node, DOM-overlay and React Native imports", () => {
    const core = [
      "index.ts",
      "schema.ts",
      "decode.ts",
      "client.ts",
      "status.ts",
      "machine.ts",
      "gate.ts",
      "source.ts",
      "markers.ts",
    ];
    for (const file of core) {
      expect(read(file), file).not.toMatch(
        /from "(node:|react-native|react-dom|\.\/server|\.\/web|\.\/native)/,
      );
    }
  });
});
