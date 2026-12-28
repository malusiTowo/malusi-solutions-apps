import type { AnnotationDraftInput } from "./schema";

/** A 1×1 PNG, the smallest payload that passes signature sniffing. */
export const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

export const validDraft = (
  overrides: Partial<AnnotationDraftInput> = {},
): AnnotationDraftInput => ({
  surface: "web",
  route: "/habits/42",
  locator: { selector: "main > button:nth-of-type(2)", testId: "save" },
  source: { file: "apps/habitual/api/src/app/page.tsx", line: 24 },
  boundingBox: { x: 10, y: 20, width: 120, height: 40 },
  viewport: { width: 1280, height: 720, scrollX: 0, scrollY: 0, pixelRatio: 2 },
  comment: "Make this button the accent colour",
  ...overrides,
});
