import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import { Effect, Either } from "effect";
import * as fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isInside, locateProductDir, resolveInside } from "./paths";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const ROOT = resolve("/srv/repo/apps/demo/.prototype");

describe("resolveInside", () => {
  it("resolves ordinary names under the root", () => {
    const result = Effect.runSync(resolveInside(ROOT, "screenshots", "a.png"));
    expect(result).toBe(join(ROOT, "screenshots", "a.png"));
  });

  it("refuses traversal, absolute paths, NUL bytes and the root itself", () => {
    for (const segments of [
      ["../x"],
      ["screenshots", "../../x"],
      ["/etc/passwd"],
      ["a\0b"],
      ["."],
      [""],
    ]) {
      const result = Effect.runSync(Effect.either(resolveInside(ROOT, ...segments)));
      expect(Either.isLeft(result), JSON.stringify(segments)).toBe(true);
    }
  });

  it("never yields a path outside the root, for any segments (fuzz)", () => {
    const segment = fc.oneof(
      fc.constantFrom("..", ".", "/", "../..", "..\\..", "screenshots", "%2e%2e", "\0"),
      fc.string({ maxLength: 16 }),
    );
    fc.assert(
      fc.property(fc.array(segment, { minLength: 1, maxLength: 6 }), (segments) => {
        const result = Effect.runSync(Effect.either(resolveInside(ROOT, ...segments)));
        if (Either.isRight(result)) {
          expect(result.right.startsWith(ROOT + sep)).toBe(true);
          expect(isInside(ROOT, result.right)).toBe(true);
        }
      }),
    );
  });
});

describe("locateProductDir", () => {
  let repo: string;

  beforeAll(async () => {
    repo = await mkdtemp(join(tmpdir(), "annotate-repo-"));
    await writeFile(join(repo, "pnpm-workspace.yaml"), "packages: []\n");
    await mkdir(join(repo, "apps", "demo", "api", "src"), { recursive: true });
  });

  afterAll(async () => {
    await rm(repo, { recursive: true, force: true });
  });

  it("finds apps/<product> from the api app (next dev's cwd)", () => {
    expect(Effect.runSync(locateProductDir("demo", join(repo, "apps", "demo", "api")))).toBe(
      join(repo, "apps", "demo"),
    );
  });

  it("finds it from the repo root and from deeper inside the product", () => {
    expect(Effect.runSync(locateProductDir("demo", repo))).toBe(join(repo, "apps", "demo"));
    expect(Effect.runSync(locateProductDir("demo", join(repo, "apps", "demo", "api", "src")))).toBe(
      join(repo, "apps", "demo"),
    );
  });

  it("refuses to guess when the product is not there", () => {
    const missing = Effect.runSync(Effect.either(locateProductDir("other", repo)));
    expect(Either.isLeft(missing) && missing.left._tag).toBe("ProductDirNotFoundError");
    const outside = Effect.runSync(Effect.either(locateProductDir("demo", tmpdir())));
    expect(Either.isLeft(outside)).toBe(true);
  });
});
