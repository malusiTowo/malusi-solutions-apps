import * as fc from "fast-check";
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "../proxy";

fc.configureGlobal({ numRuns: Number(process.env.FUZZ_RUNS ?? 100) });

const requestFor = (pathname: string) => new NextRequest(new URL(pathname, "https://malusi.test/"));

it("hostile or odd first segments never open a redirect off-site", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.string({ minLength: 0, maxLength: 64 }),
      fc.option(fc.webPath(), { nil: undefined }),
      async (segment, rest) => {
        const encoded = encodeURIComponent(segment).replace(/%2F/gi, "");
        const path = `/${encoded || "x"}${rest ?? ""}`;
        const response = proxy(requestFor(path.startsWith("/") ? path : `/${path}`));
        const location = response.headers.get("location");
        if (location) {
          const url = new URL(location, "https://malusi.test/");
          expect(url.origin).toBe("https://malusi.test");
          expect(url.username).toBe("");
          expect(url.password).toBe("");
        }
        const rewrite = response.headers.get("x-middleware-rewrite");
        if (rewrite) {
          const url = new URL(rewrite);
          expect(url.origin).toBe("https://malusi.test");
          expect(url.username).toBe("");
          expect(url.password).toBe("");
        }
        expect([200, 308, 404]).toContain(response.status);
      },
    ),
  );
});
