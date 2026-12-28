import { Effect, Either } from "effect";
import { describe, expect, it } from "vitest";
import { decodeStrict } from "./decode";
import {
  AnnotationDraft,
  AnnotationLimits,
  AnnotationQuery,
  AnnotationUpdate,
  isRepoRelativePath,
  screenshotDataUrlMaxLength,
} from "./schema";
import { TINY_PNG_DATA_URL, validDraft } from "./testing";

const decodeDraft = (input: unknown) =>
  Effect.runSync(Effect.either(decodeStrict(AnnotationDraft)(input)));

const UUID = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";

const box = (patch: object) => ({ ...validDraft().boundingBox, ...patch });
const withFile = (file: string) => validDraft({ source: { file, line: 1 } });
const decodeUpdate = (input: unknown) =>
  Effect.runSync(Effect.either(decodeStrict(AnnotationUpdate)(input)));
const decodeQuery = (input: unknown) =>
  Effect.runSync(Effect.either(decodeStrict(AnnotationQuery)(input)));

describe("AnnotationDraft", () => {
  it("accepts a complete draft and trims the comment", () => {
    const result = decodeDraft(validDraft({ comment: "  tighten spacing  " }));
    expect(Either.isRight(result) && result.right.comment).toBe("tighten spacing");
  });

  it("accepts unicode, emoji and right-to-left comments", () => {
    for (const comment of ["🎯 move this up", "أعد ترتيب هذا الزر", "שנה את הצבע", "ünïcödé ✓"]) {
      expect(Either.isRight(decodeDraft(validDraft({ comment })))).toBe(true);
    }
  });

  it("rejects empty, whitespace-only and oversized comments", () => {
    expect(Either.isLeft(decodeDraft(validDraft({ comment: "" })))).toBe(true);
    expect(Either.isLeft(decodeDraft(validDraft({ comment: " \n\t " })))).toBe(true);
    const tooLong = "x".repeat(AnnotationLimits.commentMaxLength + 1);
    expect(Either.isLeft(decodeDraft(validDraft({ comment: tooLong })))).toBe(true);
    const atLimit = "x".repeat(AnnotationLimits.commentMaxLength);
    expect(Either.isRight(decodeDraft(validDraft({ comment: atLimit })))).toBe(true);
  });

  it("rejects missing fields and wrong types", () => {
    const { route: _route, ...withoutRoute } = validDraft();
    expect(Either.isLeft(decodeDraft(withoutRoute))).toBe(true);
    expect(Either.isLeft(decodeDraft({ ...validDraft(), surface: "desktop" }))).toBe(true);
    expect(
      Either.isLeft(
        decodeDraft({ ...validDraft(), boundingBox: { x: "1", y: 0, width: 1, height: 1 } }),
      ),
    ).toBe(true);
    expect(Either.isLeft(decodeDraft(null))).toBe(true);
    expect(Either.isLeft(decodeDraft([]))).toBe(true);
  });

  it("rejects non-finite and negative geometry", () => {
    expect(Either.isLeft(decodeDraft(validDraft({ boundingBox: box({ x: Number.NaN }) })))).toBe(
      true,
    );
    expect(Either.isLeft(decodeDraft(validDraft({ boundingBox: box({ width: -1 }) })))).toBe(true);
    expect(
      Either.isLeft(decodeDraft(validDraft({ boundingBox: box({ y: Number.POSITIVE_INFINITY }) }))),
    ).toBe(true);
    // Zero-size elements are real (empty divs, collapsed nodes) and stay annotatable.
    expect(
      Either.isRight(decodeDraft(validDraft({ boundingBox: box({ width: 0, height: 0 }) }))),
    ).toBe(true);
  });

  it("rejects unknown keys, including __proto__, at any depth", () => {
    const pollutedTop = JSON.parse(`{"__proto__":{"polluted":true}}`) as object;
    expect(Either.isLeft(decodeDraft({ ...validDraft(), ...pollutedTop }))).toBe(true);
    const pollutedNested = JSON.parse(
      `{"selector":"a","__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}}}`,
    ) as object;
    expect(Either.isLeft(decodeDraft(validDraft({ locator: pollutedNested as never })))).toBe(true);
    expect(Either.isLeft(decodeDraft({ ...validDraft(), status: "resolved" }))).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("requires a locator with at least one identifying field", () => {
    expect(Either.isLeft(decodeDraft(validDraft({ locator: {} })))).toBe(true);
    expect(Either.isLeft(decodeDraft(validDraft({ locator: { text: "Save" } })))).toBe(true);
    expect(Either.isRight(decodeDraft(validDraft({ locator: { nativeId: "save-button" } })))).toBe(
      true,
    );
  });

  it("only accepts absolute pathnames as routes", () => {
    for (const route of ["/", "/habit/[id]", "/habit/123?tab=stats", "/ünï/çødé"]) {
      expect(Either.isRight(decodeDraft(validDraft({ route })))).toBe(true);
    }
    for (const route of ["", "habits", "//evil.example/x", "https://evil.example/", "/a\nb"]) {
      expect(Either.isLeft(decodeDraft(validDraft({ route })))).toBe(true);
    }
  });

  it("rejects source paths that could leave the repo", () => {
    for (const file of [
      "../secrets.ts",
      "apps/../../etc/passwd",
      "/etc/passwd",
      "C:/x.tsx",
      "a\\b.tsx",
      "a//b.tsx",
    ]) {
      expect(Either.isLeft(decodeDraft(withFile(file))), file).toBe(true);
    }
    expect(Either.isLeft(decodeDraft(validDraft({ source: { file: "a.tsx", line: 0 } })))).toBe(
      true,
    );
  });

  it("accepts PNG, JPEG and WebP data URLs and rejects anything else", () => {
    expect(Either.isRight(decodeDraft(validDraft({ screenshot: TINY_PNG_DATA_URL })))).toBe(true);
    for (const screenshot of [
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      "data:text/html;base64,PGgxPmhpPC9oMT4=",
      "screenshots/../../x.png",
      "https://example.com/x.png",
      "data:image/png;base64,not base64!",
    ]) {
      expect(Either.isLeft(decodeDraft(validDraft({ screenshot }))), screenshot).toBe(true);
    }
  });

  it("rejects screenshots over the size limit before decoding them", () => {
    const oversized = `data:image/png;base64,${"A".repeat(screenshotDataUrlMaxLength)}`;
    expect(Either.isLeft(decodeDraft(validDraft({ screenshot: oversized })))).toBe(true);
  });
});

describe("AnnotationUpdate", () => {
  it("needs a UUID and at least one change", () => {
    expect(Either.isRight(decodeUpdate({ id: UUID, status: "resolved" }))).toBe(true);
    expect(Either.isRight(decodeUpdate({ id: UUID, comment: "reworded" }))).toBe(true);
    expect(Either.isLeft(decodeUpdate({ id: UUID }))).toBe(true);
    for (const id of ["../../etc/passwd", "1", "", "3f2504e0-4f89-41d3-9a0c-0305e82c330g"]) {
      expect(Either.isLeft(decodeUpdate({ id, status: "open" })), id).toBe(true);
    }
    expect(Either.isLeft(decodeUpdate({ id: UUID, status: "deleted" }))).toBe(true);
  });
});

describe("AnnotationQuery", () => {
  it("validates each filter", () => {
    expect(Either.isRight(decodeQuery({ status: "open", surface: "native", route: "/x" }))).toBe(
      true,
    );
    expect(Either.isLeft(decodeQuery({ status: "all" }))).toBe(true);
    expect(Either.isLeft(decodeQuery({ limit: "10" }))).toBe(true);
  });
});

describe("isRepoRelativePath", () => {
  it("accepts ordinary paths, including route groups and dynamic segments", () => {
    expect(isRepoRelativePath("apps/habitual/mobile/src/app/(tabs)/index.tsx")).toBe(true);
    expect(isRepoRelativePath("apps/habitual/mobile/src/app/habit/[id].tsx")).toBe(true);
  });
});
