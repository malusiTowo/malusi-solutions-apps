import * as path from "node:path";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { resolveInside } from "./artifacts";
import { artifactBaseName, BASENAME_MAX, claimUniqueName, SEGMENT_MAX, slugify } from "./names";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Titles an attacker or a careless test author could write. */
const hostileTitle = fc.oneof(
  fc.string({ unit: "grapheme", maxLength: 300 }),
  fc.string({ unit: "binary", maxLength: 300 }),
  fc
    .array(
      fc.constantFrom(
        "..",
        "/",
        "\\",
        ".",
        " ",
        "\u0000",
        "🚀",
        "é",
        "C:",
        "~",
        "%2e%2e",
        "\n",
        "-",
      ),
      {
        maxLength: 40,
      },
    )
    .map((parts) => parts.join("")),
  fc.string({ minLength: 500, maxLength: 5_000 }),
);

describe("artifact names under adversarial titles", () => {
  it("slugify always yields a bounded lowercase-ASCII slug", async () => {
    await fc.assert(
      fc.property(hostileTitle, (title) => {
        const slug = slugify(title);
        expect(slug).toMatch(SLUG);
        expect(slug.length).toBeLessThanOrEqual(SEGMENT_MAX);
      }),
    );
  });

  it("every artifact name resolves to a direct child of the output folder", async () => {
    const root = path.resolve("/opt/cursor/artifacts");
    await fc.assert(
      fc.property(
        hostileTitle,
        hostileTitle,
        hostileTitle,
        fc.option(hostileTitle, { nil: undefined }),
        (app, flow, viewport, name) => {
          const base = artifactBaseName({
            app,
            flow,
            viewport,
            ...(name === undefined ? {} : { name }),
          });
          expect(base).toMatch(SLUG);
          expect(base.length).toBeLessThanOrEqual(BASENAME_MAX);
          const file = claimUniqueName(base, ".webm", new Set());
          expect(path.dirname(resolveInside(root, file))).toBe(root);
        },
      ),
    );
  });

  it("claimUniqueName never hands out a name twice", async () => {
    await fc.assert(
      fc.property(fc.array(hostileTitle, { maxLength: 60 }), (titles) => {
        const taken = new Set<string>();
        const names = titles.map((t) => claimUniqueName(slugify(t), ".png", taken));
        expect(new Set(names).size).toBe(names.length);
      }),
    );
  });

  it("resolveInside either refuses a name or keeps it inside the root", async () => {
    const root = path.resolve("/opt/cursor/artifacts");
    await fc.assert(
      fc.property(hostileTitle, (name) => {
        let dest: string;
        try {
          dest = resolveInside(root, name);
        } catch (error) {
          expect((error as Error).name).toBe("PathEscapeError");
          return;
        }
        expect(path.dirname(dest)).toBe(root);
        expect(path.relative(root, dest).startsWith("..")).toBe(false);
      }),
    );
  });
});
