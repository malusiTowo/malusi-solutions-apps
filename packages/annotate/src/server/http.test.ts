import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Annotation, requestBodyMaxBytes, screenshotDataUrlMaxLength } from "../schema";
import { TINY_PNG_DATA_URL, validDraft } from "../testing";
import { type AnnotationsHandlerOptions, handleAnnotationsRequest } from "./http";

let root: string;
let prototypeDir: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "annotate-http-"));
  prototypeDir = join(root, ".prototype");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const options = (
  overrides: Partial<AnnotationsHandlerOptions> = {},
): AnnotationsHandlerOptions => ({
  product: "demo",
  prototypeDir,
  env: { NODE_ENV: "development" },
  ...overrides,
});

const URL_BASE = "http://localhost:3000/api/dev/annotations";

const request = (
  method: string,
  body?: unknown,
  init: { headers?: Record<string, string>; url?: string; raw?: string } = {},
) =>
  new Request(init.url ?? URL_BASE, {
    method,
    headers: {
      host: "localhost:3000",
      ...(body !== undefined || init.raw !== undefined
        ? { "content-type": "application/json" }
        : {}),
      ...init.headers,
    },
    ...(init.raw !== undefined
      ? { body: init.raw }
      : body !== undefined
        ? { body: JSON.stringify(body) }
        : {}),
  });

/** Every shape the API answers with, loosely, for assertions. */
interface ResponseBody {
  readonly error: { readonly code: string; readonly message: string; readonly issues: string[] };
  readonly annotation: Annotation;
  readonly annotations: Annotation[];
}

const call = async (req: Request, opts = options()) => {
  const response = await handleAnnotationsRequest(req, opts);
  const text = await response.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = undefined;
  }
  return { status: response.status, headers: response.headers, text, json: json as ResponseBody };
};

const prototypeExists = async () =>
  readdir(prototypeDir).then(
    () => true,
    () => false,
  );

describe("production gating", () => {
  it("returns 404 in production, even with ANNOTATE_DEV_API=1, and touches nothing", async () => {
    const response = await call(
      request("POST", validDraft()),
      options({ env: { NODE_ENV: "production", ANNOTATE_DEV_API: "1" } }),
    );
    expect(response.status).toBe(404);
    expect(response.text).toBe("Not Found");
    expect(await prototypeExists()).toBe(false);
  });

  it("returns 404 on Vercel deployments whatever NODE_ENV and the flag say", async () => {
    for (const env of [
      { NODE_ENV: "development", VERCEL: "1" },
      { NODE_ENV: "development", VERCEL_ENV: "preview", ANNOTATE_DEV_API: "1" },
      { NODE_ENV: "test", VERCEL: "1", ANNOTATE_DEV_API: "1" },
    ]) {
      const response = await call(request("GET"), options({ env }));
      expect(response.status).toBe(404);
    }
    expect(await prototypeExists()).toBe(false);
  });

  it("returns 404 when NODE_ENV is missing", async () => {
    const response = await call(request("GET"), options({ env: { ANNOTATE_DEV_API: "1" } }));
    expect(response.status).toBe(404);
  });

  it("gates before authorization, so production never reveals the API exists", async () => {
    const response = await call(
      request("GET", undefined, { headers: { host: "evil.example" } }),
      options({ env: { NODE_ENV: "production" } }),
    );
    expect(response.status).toBe(404);
  });
});

describe("request authorization", () => {
  it("refuses a public Host header (DNS rebinding)", async () => {
    const response = await call(
      request("GET", undefined, { headers: { host: "evil.example:3000" } }),
    );
    expect(response.status).toBe(403);
    expect(response.json.error.code).toBe("forbidden_host");
  });

  it("accepts a LAN address (a phone on the same network)", async () => {
    const response = await call(
      request("GET", undefined, { headers: { host: "192.168.1.20:3000" } }),
    );
    expect(response.status).toBe(200);
  });

  it("refuses a cross-origin browser request", async () => {
    const response = await call(
      request("POST", validDraft(), { headers: { origin: "https://evil.example" } }),
    );
    expect(response.status).toBe(403);
    expect(response.json.error.code).toBe("forbidden_origin");
    expect(await prototypeExists()).toBe(false);
  });

  it("accepts a same-origin browser request", async () => {
    const response = await call(
      request("POST", validDraft(), { headers: { origin: "http://localhost:3000" } }),
    );
    expect(response.status).toBe(201);
  });

  it("requires the token when one is configured, compared in constant time", async () => {
    const env = { NODE_ENV: "development", ANNOTATE_DEV_TOKEN: "correct-horse-battery" };
    expect((await call(request("GET"), options({ env }))).status).toBe(401);
    expect(
      (
        await call(
          request("GET", undefined, { headers: { "x-annotate-token": "wrong" } }),
          options({ env }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await call(
          request("GET", undefined, { headers: { "x-annotate-token": "correct-horse-battery" } }),
          options({ env }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("validation", () => {
  it("rejects invalid JSON", async () => {
    const response = await call(request("POST", undefined, { raw: "{not json" }));
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe("invalid_json");
  });

  it("rejects a non-JSON content type", async () => {
    const response = await call(
      new Request(URL_BASE, {
        method: "POST",
        headers: { host: "localhost:3000", "content-type": "text/plain" },
        body: JSON.stringify(validDraft()),
      }),
    );
    expect(response.status).toBe(415);
  });

  it("rejects missing fields and wrong types with the failing paths", async () => {
    const { comment: _comment, ...withoutComment } = validDraft();
    const response = await call(request("POST", { ...withoutComment, surface: 3 }));
    expect(response.status).toBe(400);
    expect(response.json.error.code).toBe("invalid_request");
    expect(response.json.error.issues.join("\n")).toMatch(/surface/);
  });

  it("rejects prototype-pollution keys", async () => {
    const raw = JSON.stringify(validDraft()).replace(/^\{/, '{"__proto__":{"admin":true},');
    const response = await call(request("POST", undefined, { raw }));
    expect(response.status).toBe(400);
    expect(({} as Record<string, unknown>).admin).toBeUndefined();
  });

  it("rejects bodies over the limit without buffering them", async () => {
    const huge = JSON.stringify({ ...validDraft(), comment: "x".repeat(requestBodyMaxBytes) });
    const response = await call(request("POST", undefined, { raw: huge }));
    expect(response.status).toBe(413);
  });

  it("rejects a screenshot over its own limit even when the body fits", async () => {
    const screenshot = `data:image/png;base64,${"A".repeat(screenshotDataUrlMaxLength)}`;
    const response = await call(request("POST", validDraft({ screenshot })));
    expect(response.status).toBe(400);
    expect(await prototypeExists()).toBe(false);
  });

  it("rejects ids that are not UUIDs, including traversal attempts", async () => {
    for (const id of ["../../etc/passwd", "..%2F..%2Fx", "screenshots/x"]) {
      const response = await call(request("PATCH", { id, status: "resolved" }));
      expect(response.status, id).toBe(400);
    }
  });

  it("rejects unknown and repeated query parameters", async () => {
    expect((await call(request("GET", undefined, { url: `${URL_BASE}?limit=5` }))).status).toBe(
      400,
    );
    expect(
      (await call(request("GET", undefined, { url: `${URL_BASE}?status=open&status=resolved` })))
        .status,
    ).toBe(400);
    expect((await call(request("GET", undefined, { url: `${URL_BASE}?status=all` }))).status).toBe(
      400,
    );
  });

  it("refuses other methods", async () => {
    const response = await call(request("DELETE"));
    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, POST, PATCH");
  });
});

describe("happy path", () => {
  it("creates, lists, filters and updates notes in .prototype/annotations.json", async () => {
    const created = await call(request("POST", validDraft({ screenshot: TINY_PNG_DATA_URL })));
    expect(created.status).toBe(201);
    expect(created.headers.get("cache-control")).toBe("no-store");
    const note = created.json.annotation;
    expect(note).toMatchObject({
      product: "demo",
      status: "open",
      screenshot: `screenshots/${note.id}.png`,
    });

    const listed = await call(
      request("GET", undefined, { url: `${URL_BASE}?route=%2Fhabits%2F42` }),
    );
    expect(listed.json.annotations.map((n) => n.id)).toEqual([note.id]);
    const elsewhere = await call(request("GET", undefined, { url: `${URL_BASE}?route=%2Fother` }));
    expect(elsewhere.json.annotations).toEqual([]);

    const resolved = await call(request("PATCH", { id: note.id, status: "resolved" }));
    expect(resolved.json.annotation.status).toBe("resolved");
    const file = JSON.parse(await readFile(join(prototypeDir, "annotations.json"), "utf8")) as {
      annotations: Annotation[];
    };
    expect(file.annotations[0]?.status).toBe("resolved");

    const invalid = await call(request("PATCH", { id: note.id, status: "dismissed" }));
    expect(invalid.status).toBe(409);
  });

  it("reports a corrupted store clearly instead of overwriting it", async () => {
    const { mkdir, writeFile } = await import("node:fs/promises");
    await mkdir(prototypeDir, { recursive: true });
    await writeFile(join(prototypeDir, "annotations.json"), "{ half");
    const response = await call(request("POST", validDraft()));
    expect(response.status).toBe(500);
    expect(response.json.error.code).toBe("store_corrupted");
    expect(await readFile(join(prototypeDir, "annotations.json"), "utf8")).toBe("{ half");
  });

  it("refuses an invalid product name in its own configuration", async () => {
    const response = await call(request("GET"), options({ product: "../escape" }));
    expect(response.status).toBe(400);
  });
});
