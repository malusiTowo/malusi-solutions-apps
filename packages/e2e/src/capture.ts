import type { Page, TestInfo } from "@playwright/test";
import { KEY_SCREEN_PREFIX, keyScreenFileName, slugify } from "./names";

/** The app slug a config was built for (`defineE2EConfig({ app })`). */
export function appOf(testInfo: TestInfo): string {
  const app = testInfo.config.metadata["app"];
  return typeof app === "string" && app.length > 0 ? app : "app";
}

/** The `flow(...)` annotation of the test, or its slugified title. */
export function flowOf(testInfo: TestInfo): string {
  const annotation = testInfo.annotations.find((a) => a.type === "flow");
  return annotation?.description ?? slugify(testInfo.title);
}

/** The video's action/title overlay is drawn in the page; keep it out of stills. */
const HIDE_VIDEO_OVERLAY = "x-pw-glass { display: none !important; }";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Renders a value (typically an API response) into the page, so a test that
 * only talks to an endpoint still leaves a readable video and screenshot.
 */
export async function showResult(page: Page, title: string, value: unknown): Promise<void> {
  await page.setContent(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>` +
      `<style>body{margin:0;padding:24px;font:15px ui-monospace,monospace;background:#0b0b10;color:#e8e8f0}` +
      `h1{font:600 18px system-ui;margin:0 0 16px}pre{white-space:pre-wrap;word-break:break-word}</style></head>` +
      `<body><h1>${escapeHtml(title)}</h1><pre>${escapeHtml(JSON.stringify(value, null, 2))}</pre></body></html>`,
  );
}

/**
 * Screenshot of a key screen, saved as `<app>-<flow>-<viewport>-<name>.png` in
 * the test's output folder and attached to the report so the artifact
 * collector can pick it up.
 */
export async function captureKeyScreen(
  page: Page,
  testInfo: TestInfo,
  name: string,
  options: { readonly fullPage?: boolean } = {},
): Promise<string> {
  const fileName = keyScreenFileName({
    app: appOf(testInfo),
    flow: flowOf(testInfo),
    viewport: testInfo.project.name,
    name,
  });
  const path = testInfo.outputPath(fileName);
  await page.screenshot({
    path,
    fullPage: options.fullPage ?? false,
    animations: "disabled",
    caret: "hide",
    style: HIDE_VIDEO_OVERLAY,
  });
  // Pushed rather than `attach`ed: `attach({ path })` copies the file under a
  // hashed name, and the collector wants this predictable one.
  testInfo.attachments.push({
    name: `${KEY_SCREEN_PREFIX}${fileName}`,
    path,
    contentType: "image/png",
  });
  return path;
}
