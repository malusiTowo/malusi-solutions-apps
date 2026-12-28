import {
  test as base,
  expect,
  type BrowserContext,
  type ConsoleMessage,
  type Page,
  type Request,
  type Response,
  type TestInfo,
  type WebError,
} from "@playwright/test";
import { ErrorCollector, isNetworkEcho, type AllowedError } from "./problems";
import { guardRequest } from "./request-guard";

export interface E2EOptions {
  /**
   * Narrow exceptions to the zero-error rule, set per test or per file with
   * `test.use({ allowedErrors: [...] })`. Never set globally.
   */
  readonly allowedErrors: ReadonlyArray<AllowedError>;
  /** Fail on network failures too (aborted, DNS, blocked). Default: report only. */
  readonly failOnRequestFailed: boolean;
  /**
   * Abort requests to any host other than the app under test, so CI never talks
   * to third parties. Aborted requests are reported, not failed.
   */
  readonly blockThirdParty: boolean;
  /**
   * Harness self-tests only: assert the guard *would* fail this test with a
   * message matching this pattern, instead of failing it.
   */
  readonly selfTestExpectFailure: RegExp | undefined;
}

export interface E2EFixtures {
  /** The errors recorded for the current test. */
  readonly e2eErrors: ErrorCollector;
  readonly e2eGuard: void;
}

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const SETTLE_MS = 1_000;

async function settle(page: Page): Promise<void> {
  if (page.isClosed()) return;
  // Two frames plus a macrotask lets queued console/pageerror events and
  // responses reach the listeners before verification.
  const flush = page
    .evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0))),
        ),
    )
    .catch(() => undefined);
  await Promise.race([flush, new Promise((r) => setTimeout(r, SETTLE_MS))]);
}

function listen(context: BrowserContext, collector: ErrorCollector): () => void {
  const onWebError = (webError: WebError) => {
    const error = webError.error();
    collector.record({
      kind: "pageerror",
      message: error.stack ? `${error.message}\n${error.stack}` : error.message,
      url: webError.page()?.url() ?? "",
    });
  };
  const onConsole = (msg: ConsoleMessage) => {
    if (msg.type() !== "error" || isNetworkEcho(msg.text())) return;
    collector.record({
      kind: "console",
      message: msg.text(),
      url: msg.location().url || msg.page()?.url() || "",
    });
  };
  const onResponse = (res: Response) => {
    if (res.status() < 500) return;
    collector.record({
      kind: "http",
      status: res.status(),
      method: res.request().method(),
      url: res.url(),
    });
  };
  const onRequestFailed = (req: Request) => {
    collector.record({
      kind: "requestfailed",
      failure: req.failure()?.errorText ?? "unknown",
      method: req.method(),
      url: req.url(),
    });
  };
  context.on("weberror", onWebError);
  context.on("console", onConsole);
  context.on("response", onResponse);
  context.on("requestfailed", onRequestFailed);
  return () => {
    context.off("weberror", onWebError);
    context.off("console", onConsole);
    context.off("response", onResponse);
    context.off("requestfailed", onRequestFailed);
  };
}

async function attachReport(testInfo: TestInfo, collector: ErrorCollector): Promise<void> {
  const snapshot = collector.snapshot();
  if (snapshot.unexpected.length + snapshot.allowed.length + snapshot.reported.length === 0) return;
  await testInfo.attach("e2e-problems", {
    body: JSON.stringify(snapshot, null, 2),
    contentType: "application/json",
  });
}

export const test = base.extend<E2EOptions & E2EFixtures>({
  allowedErrors: [[], { option: true }],
  failOnRequestFailed: [false, { option: true }],
  blockThirdParty: [true, { option: true }],
  selfTestExpectFailure: [undefined, { option: true }],

  e2eErrors: async ({ allowedErrors, failOnRequestFailed }, use) => {
    await use(new ErrorCollector({ allowedErrors, failOnRequestFailed }));
  },

  request: async ({ request, e2eErrors }, use) => {
    await use(guardRequest(request, e2eErrors));
  },

  e2eGuard: [
    async (
      { context, page, e2eErrors, blockThirdParty, selfTestExpectFailure, baseURL },
      use,
      testInfo,
    ) => {
      const stop = listen(context, e2eErrors);
      if (blockThirdParty) {
        const appHost = baseURL ? new URL(baseURL).host : undefined;
        await context.route(
          (url) =>
            (url.protocol === "http:" || url.protocol === "https:") &&
            url.host !== appHost &&
            !LOCAL_HOSTS.has(url.hostname),
          (route) => route.abort("blockedbyclient"),
        );
      }

      await use();

      // Catch what arrives after the body: late async errors, then anything
      // raised while the page unloads. Closing here (rather than leaving it to
      // the context fixture) keeps those events inside this test's verdict.
      const pages = new Set([page, ...context.pages()]);
      for (const p of pages) await settle(p);
      for (const p of pages) await p.close().catch(() => undefined);
      await new Promise((r) => setTimeout(r, 50));
      stop();

      await attachReport(testInfo, e2eErrors);
      if (selfTestExpectFailure === undefined) {
        e2eErrors.verify();
        return;
      }
      expect(() => e2eErrors.verify(), "zero-error guard should have failed this test").toThrow(
        selfTestExpectFailure,
      );
    },
    { auto: true, title: "zero-error guard" },
  ],
});

export { expect };

/**
 * `test.use(allowErrors(...entries))`. Playwright reads a bare array option
 * whose second element is an object as a `[value, options]` fixture tuple, so
 * a two-entry list passed directly would arrive as its first entry.
 */
export function allowErrors(...entries: ReadonlyArray<AllowedError>): {
  allowedErrors: [ReadonlyArray<AllowedError>, { scope: "test" }];
} {
  return { allowedErrors: [entries, { scope: "test" }] };
}

/** Annotation naming the flow a test records, used in artifact filenames. */
export function flow(name: string): { annotation: { type: "flow"; description: string } } {
  return { annotation: { type: "flow", description: name } };
}
