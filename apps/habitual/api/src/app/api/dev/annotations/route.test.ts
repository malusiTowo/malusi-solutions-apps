import { afterEach, describe, expect, it, vi } from "vitest";

const request = (method: string, body?: unknown) =>
  new Request("http://localhost:3000/api/dev/annotations", {
    method,
    headers: { host: "localhost:3000", "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** Fresh module per case: `~/env` reads the environment once, at import. */
async function loadRoute() {
  vi.resetModules();
  return import("./route");
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("/api/dev/annotations", () => {
  it("is a 404 in production, even with ANNOTATE_DEV_API=1", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ANNOTATE_DEV_API", "1");
    const route = await loadRoute();
    for (const handler of [route.GET, route.POST, route.PATCH]) {
      const response = await handler(request("POST", { comment: "x" }));
      expect(response.status).toBe(404);
    }
  });

  it("is a 404 on Vercel, even in development with ANNOTATE_DEV_API=1", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("ANNOTATE_DEV_API", "1");
    const route = await loadRoute();
    expect((await route.GET(request("GET"))).status).toBe(404);
    expect((await route.POST(request("POST", { comment: "x" }))).status).toBe(404);
  });

  it("refuses requests addressed to a public hostname in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const route = await loadRoute();
    const response = await route.GET(
      new Request("http://evil.example/api/dev/annotations", { headers: { host: "evil.example" } }),
    );
    expect(response.status).toBe(403);
  });
});
