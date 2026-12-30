import type { ErrorEvent } from "@sentry/nextjs";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scrubEvent } from "./scrub";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const SECRET = "visitor-secret";

describe("scrubEvent (fuzz)", () => {
  it("drops everything about the visitor, wherever Sentry put it", async () => {
    const filler = fc.webQueryParameters();
    await fc.assert(
      fc.property(filler, fc.constantFrom("?", "#", "?#", "#?"), (query, separator) => {
        const event = scrubEvent({
          type: undefined,
          message: "Broke",
          user: { ip_address: SECRET, email: SECRET },
          breadcrumbs: [{ message: SECRET }],
          request: {
            url: `https://malusi.test/films${separator}${query}${SECRET}`,
            query_string: SECRET,
            cookies: { session: SECRET },
            headers: { "User-Agent": SECRET, Referer: SECRET },
            data: SECRET,
          },
        });
        expect(JSON.stringify(event)).not.toContain(SECRET);
        expect(event.request).toEqual({ url: "https://malusi.test/films" });
      }),
    );
  });

  it("keeps what is needed to find the fault", () => {
    const event: ErrorEvent = {
      type: undefined,
      environment: "production",
      exception: { values: [{ type: "TypeError", value: "x is undefined" }] },
    };
    expect(scrubEvent(event)).toEqual(event);
  });
});
