import type { Page } from "@playwright/test";

/**
 * Pages that misbehave on purpose, for proving the zero-error guard works.
 * They are served by `page.route` under `/__e2e__/self-test/` on the app's own
 * origin, so the app under test needs no extra routes.
 */

export const SELF_TEST_BASE = "/__e2e__/self-test";
/** A foreign origin; only reachable because `installSelfTestRoutes` serves it. */
export const THIRD_PARTY_ORIGIN = "https://widgets.example.test";

export const SelfTestMessages = {
  console: "e2e-self-test: injected console.error",
  pageError: "e2e-self-test: injected uncaught exception",
  thirdParty: "e2e-self-test: third-party widget failed",
  afterNavigation: "e2e-self-test: error after navigation",
  onClose: "e2e-self-test: error while the page closes",
} as const;

/**
 * A value as a JavaScript literal that is safe inside an inline `<script>`:
 * `JSON.stringify` alone leaves `</script>` and U+2028/U+2029 intact.
 */
export function jsLiteral(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>/\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

const page = (title: string, script = "", body = "") =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>` +
  `<style>body{font:16px system-ui;padding:24px;background:#111;color:#eee}</style></head>` +
  `<body><h1>${title}</h1>${body}<script>${script}</script></body></html>`;

const pages: Record<string, { status?: number; contentType?: string; body: string }> = {
  clean: { body: page("Self-test: clean page") },
  "console-error": {
    body: page(
      "Self-test: console.error",
      `console.error(${jsLiteral(SelfTestMessages.console)});`,
    ),
  },
  "page-error": {
    body: page(
      "Self-test: uncaught exception",
      `setTimeout(() => { throw new Error(${jsLiteral(SelfTestMessages.pageError)}); }, 0);`,
    ),
  },
  "background-500": {
    body: page("Self-test: background 500", `fetch(${jsLiteral(`${SELF_TEST_BASE}/api/fail`)});`),
  },
  "graphql-error-200": {
    body: page(
      "Self-test: GraphQL error on HTTP 200",
      `fetch(${jsLiteral(`${SELF_TEST_BASE}/api/graphql-error`)}).then(r => r.json()).then(j => { document.body.dataset.errors = String(j.errors.length); });`,
    ),
  },
  "third-party-script": {
    body: page(
      "Self-test: third-party console.error",
      "",
      `<script src="${THIRD_PARTY_ORIGIN}/widget.js"></script>`,
    ),
  },
  "navigates-to-error": {
    body: page(
      "Self-test: navigates away",
      `setTimeout(() => { location.href = ${jsLiteral(`${SELF_TEST_BASE}/after-navigation`)}; }, 50);`,
    ),
  },
  "after-navigation": {
    body: page(
      "Self-test: after navigation",
      `console.error(${jsLiteral(SelfTestMessages.afterNavigation)});`,
    ),
  },
  "error-on-close": {
    body: page(
      "Self-test: error while closing",
      `addEventListener("pagehide", () => console.error(${jsLiteral(SelfTestMessages.onClose)}));`,
    ),
  },
  "request-failed": {
    body: page(
      "Self-test: failed request",
      `fetch(${jsLiteral(`${SELF_TEST_BASE}/api/abort`)}).catch(() => { document.body.dataset.failed = "1"; });`,
    ),
  },
  "api/fail": { status: 500, contentType: "application/json", body: `{"error":"injected"}` },
  "api/graphql-error": {
    contentType: "application/json",
    body: JSON.stringify({ errors: [{ message: 'Cannot query field "nope" on type "Query".' }] }),
  },
};

const thirdPartyWidget = `console.error(${jsLiteral(SelfTestMessages.thirdParty)});`;

export type SelfTestPage = keyof typeof pages;

export const selfTestPath = (name: SelfTestPage): string => `${SELF_TEST_BASE}/${name}`;

export async function installSelfTestRoutes(target: Page): Promise<void> {
  await target.route(`${THIRD_PARTY_ORIGIN}/widget.js`, (route) =>
    route.fulfill({ contentType: "text/javascript", body: thirdPartyWidget }),
  );
  await target.route(`**${SELF_TEST_BASE}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const name = pathname.slice(SELF_TEST_BASE.length + 1);
    if (name === "api/abort") return route.abort("failed");
    const entry = pages[name];
    if (!entry) return route.fulfill({ status: 404, body: "unknown self-test page" });
    return route.fulfill({
      status: entry.status ?? 200,
      contentType: entry.contentType ?? "text/html; charset=utf-8",
      body: entry.body,
    });
  });
}
