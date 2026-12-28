import { allowErrors, expect, flow, test } from "@repo/e2e";
import {
  installSelfTestRoutes,
  SELF_TEST_BASE,
  SelfTestMessages,
  selfTestPath,
  THIRD_PARTY_ORIGIN,
} from "@repo/e2e/self-test";

/**
 * Proves the zero-error guard on pages that misbehave on purpose. Tests that
 * set `selfTestExpectFailure` pass only if the guard's end-of-test check
 * throws a matching error, so a guard that stopped noticing would turn them red.
 */

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

test.beforeEach(async ({ page }) => {
  await installSelfTestRoutes(page);
});

test.describe("zero-error guard self-test", () => {
  test("a clean page passes", flow("self-test-clean"), async ({ page, e2eErrors }) => {
    await page.goto(selfTestPath("clean"));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Self-test: clean page");
    expect(e2eErrors.problems()).toEqual([]);
  });

  test.describe("console.error", () => {
    test.use({
      selfTestExpectFailure: new RegExp(`console\\.error: ${escape(SelfTestMessages.console)}`),
    });
    test("fails the test", flow("self-test-console"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("console-error"));
      await expect.poll(() => e2eErrors.problems().map((p) => p.kind)).toContain("console");
    });
  });

  test.describe("uncaught exception", () => {
    test.use({
      selfTestExpectFailure: new RegExp(
        `uncaught page error: ${escape(SelfTestMessages.pageError)}`,
      ),
    });
    test("fails the test", flow("self-test-pageerror"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("page-error"));
      await expect.poll(() => e2eErrors.problems().map((p) => p.kind)).toContain("pageerror");
    });
  });

  test.describe("HTTP 500 from a background request", () => {
    test.use({ selfTestExpectFailure: /HTTP 500 from GET .*\/__e2e__\/self-test\/api\/fail/ });
    test("fails the test", flow("self-test-http-500"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("background-500"));
      await expect.poll(() => e2eErrors.problems().map((p) => p.kind)).toContain("http");
    });
  });

  test.describe("console.error from a third-party script", () => {
    test.use({
      selfTestExpectFailure: new RegExp(`console\\.error: ${escape(SelfTestMessages.thirdParty)}`),
    });
    test("fails the test", flow("self-test-third-party"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("third-party-script"));
      await expect.poll(() => e2eErrors.problems().length).toBeGreaterThan(0);
    });
  });

  test.describe("an error after navigation", () => {
    test.use({
      selfTestExpectFailure: new RegExp(
        `console\\.error: ${escape(SelfTestMessages.afterNavigation)}`,
      ),
    });
    test("fails the test", flow("self-test-after-navigation"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("navigates-to-error"));
      await expect(page).toHaveURL(new RegExp(`${SELF_TEST_BASE}/after-navigation$`));
      await expect.poll(() => e2eErrors.problems().length).toBeGreaterThan(0);
    });
  });

  test.describe("an error raised after the test body", () => {
    test.use({
      selfTestExpectFailure: new RegExp(
        `uncaught page error: ${escape(SelfTestMessages.pageError)}`,
      ),
    });
    test("still fails the test", flow("self-test-after-body"), async ({ page }) => {
      // Returns before the page's setTimeout throws; the guard must still see it.
      await page.goto(selfTestPath("page-error"), { waitUntil: "commit" });
    });
  });

  test.describe("an error raised while the page closes", () => {
    test.use({
      selfTestExpectFailure: new RegExp(`console\\.error: ${escape(SelfTestMessages.onClose)}`),
    });
    test("fails the test", flow("self-test-on-close"), async ({ page }) => {
      await page.goto(selfTestPath("error-on-close"));
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Self-test: error while closing",
      );
    });
  });

  test(
    "a GraphQL error on HTTP 200 is not a 5xx",
    flow("self-test-graphql-200"),
    async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("graphql-error-200"));
      await expect(page.locator("body")).toHaveAttribute("data-errors", "1");
      expect(e2eErrors.problems()).toEqual([]);
    },
  );

  test(
    "a failed request is reported, not failed",
    flow("self-test-requestfailed"),
    async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("request-failed"));
      await expect(page.locator("body")).toHaveAttribute("data-failed", "1");
      await expect
        .poll(() => e2eErrors.snapshot().reported.map((p) => p.kind))
        .toContain("requestfailed");
    },
  );

  test.describe("a failed request with failOnRequestFailed", () => {
    test.use({
      failOnRequestFailed: true,
      selfTestExpectFailure: /request failed \(net::ERR_FAILED\)/,
    });
    test("fails the test", flow("self-test-requestfailed-strict"), async ({ page }) => {
      await page.goto(selfTestPath("request-failed"));
      await expect(page.locator("body")).toHaveAttribute("data-failed", "1");
    });
  });
});

test.describe("allowlist", () => {
  test.describe("a matching entry", () => {
    test.use(
      allowErrors({
        kind: "console",
        pattern: SelfTestMessages.console,
        reason: "self-test: proves an exact match is allowed",
      }),
    );
    test(
      "lets the same console.error pass",
      flow("self-test-allow-console"),
      async ({ page, e2eErrors }) => {
        await page.goto(selfTestPath("console-error"));
        await expect.poll(() => e2eErrors.snapshot().allowed.length).toBe(1);
        expect(e2eErrors.snapshot().unexpected).toEqual([]);
      },
    );
  });

  test.describe("a matching page-error entry", () => {
    test.use(
      allowErrors({
        kind: "pageerror",
        pattern: new RegExp(`^${escape(SelfTestMessages.pageError)}\\n[\\s\\S]*$`),
        reason: "self-test: proves an anchored RegExp is allowed",
      }),
    );
    test(
      "lets the same exception pass",
      flow("self-test-allow-pageerror"),
      async ({ page, e2eErrors }) => {
        await page.goto(selfTestPath("page-error"));
        await expect.poll(() => e2eErrors.snapshot().allowed.length).toBe(1);
      },
    );
  });

  test.describe("a matching entry for a 500", () => {
    test.use(
      allowErrors({
        kind: "http",
        pattern: "500",
        url: `${SELF_TEST_BASE}/api/fail`,
        reason: "self-test: injected 500",
      }),
    );
    test(
      "lets the injected 500 pass",
      flow("self-test-allow-http"),
      async ({ page, e2eErrors }) => {
        await page.goto(selfTestPath("background-500"));
        await expect
          .poll(() => e2eErrors.snapshot().allowed.map((a) => a.problem.kind))
          .toContain("http");
        expect(e2eErrors.snapshot().unexpected).toEqual([]);
      },
    );
  });

  test.describe("a URL-scoped entry for a third-party script", () => {
    test.use(
      allowErrors({
        kind: "console",
        pattern: SelfTestMessages.thirdParty,
        url: `${THIRD_PARTY_ORIGIN}/widget.js`,
        reason: "self-test: third-party widget noise",
      }),
    );
    test(
      "lets that script's error pass",
      flow("self-test-allow-third-party"),
      async ({ page, e2eErrors }) => {
        await page.goto(selfTestPath("third-party-script"));
        await expect.poll(() => e2eErrors.snapshot().allowed.length).toBe(1);
      },
    );
  });

  test.describe("a non-matching entry", () => {
    test.use({
      ...allowErrors(
        { kind: "console", pattern: "some other message", reason: "self-test: must not match" },
        {
          kind: "pageerror",
          pattern: SelfTestMessages.console,
          reason: "self-test: right text, wrong kind",
        },
        {
          kind: "console",
          pattern: SelfTestMessages.console,
          url: "/somewhere-else",
          reason: "self-test: right text, wrong URL",
        },
      ),
      selfTestExpectFailure: new RegExp(`console\\.error: ${escape(SelfTestMessages.console)}`),
    });
    test("still fails the test", flow("self-test-allow-mismatch"), async ({ page, e2eErrors }) => {
      await page.goto(selfTestPath("console-error"));
      await expect.poll(() => e2eErrors.problems().length).toBeGreaterThan(0);
    });
  });
});
