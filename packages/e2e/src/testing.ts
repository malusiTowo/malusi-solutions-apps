/** Builders for Playwright JSON reports, shared by the collector's tests. */

export interface FakeAttachment {
  readonly name: string;
  readonly contentType: string;
  readonly path?: string;
  readonly body?: string;
}

export interface FakeTest {
  readonly title: string;
  readonly project: string;
  readonly flow?: string;
  readonly outcome?: "expected" | "unexpected" | "flaky" | "skipped";
  /** One entry per attempt; the last one is the final result. */
  readonly attempts?: ReadonlyArray<{
    readonly status: string;
    readonly attachments?: ReadonlyArray<FakeAttachment>;
    readonly errors?: ReadonlyArray<{ readonly message: string }>;
  }>;
}

export function fakeReport(app: string, tests: ReadonlyArray<FakeTest>, describe = "suite") {
  return {
    config: { metadata: { app } },
    suites: [
      {
        title: "flows.spec.ts",
        file: "flows.spec.ts",
        specs: [],
        suites: [
          {
            title: describe,
            file: "flows.spec.ts",
            specs: tests.map((t) => ({
              title: t.title,
              file: "flows.spec.ts",
              tests: [
                {
                  projectName: t.project,
                  status: t.outcome ?? "expected",
                  annotations: t.flow ? [{ type: "flow", description: t.flow }] : [],
                  results: (t.attempts ?? [{ status: "passed" }]).map((a, retry) => ({
                    retry,
                    status: a.status,
                    attachments: a.attachments ?? [],
                    errors: a.errors ?? [],
                  })),
                },
              ],
            })),
          },
        ],
      },
    ],
  };
}
