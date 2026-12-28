import { Duration, Effect, Either } from "effect";
import { describe, expect, it } from "vitest";
import { annotationsEndpoint, createAnnotationClient } from "./client";
import type { Annotation } from "./schema";
import { validDraft } from "./testing";

const annotation: Annotation = {
  id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
  product: "habitual",
  surface: "web",
  route: "/habits/42",
  locator: { selector: "main" },
  boundingBox: { x: 0, y: 0, width: 1, height: 1 },
  viewport: { width: 100, height: 100 },
  comment: "hi",
  status: "open",
  createdAt: "2026-12-28T12:00:00.000Z",
  updatedAt: "2026-12-28T12:00:00.000Z",
};

interface Recorded {
  readonly url: string;
  readonly init: RequestInit | undefined;
}

function fakeFetch(respond: (request: Recorded) => Response | Promise<Response>) {
  const requests: Recorded[] = [];
  const fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = { url: String(input), init };
    requests.push(request);
    return respond(request);
  }) as typeof globalThis.fetch;
  return { fetch, requests };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.either(effect));

describe("createAnnotationClient", () => {
  it("lists with filters and sends the token header", async () => {
    const { fetch, requests } = fakeFetch(() => json(200, { annotations: [annotation] }));
    const client = createAnnotationClient({
      endpoint: "/api/dev/annotations",
      token: "t0k3n",
      fetch,
    });
    const result = await run(client.list({ route: "/habits/42", status: "open" }));
    expect(Either.isRight(result) && result.right).toEqual([annotation]);
    expect(requests[0]?.url).toBe("/api/dev/annotations?status=open&route=%2Fhabits%2F42");
    const headers = requests[0]?.init?.headers as Record<string, string> | undefined;
    expect(headers?.["x-annotate-token"]).toBe("t0k3n");
  });

  it("validates a draft before sending it", async () => {
    const { fetch, requests } = fakeFetch(() => json(201, { annotation }));
    const client = createAnnotationClient({ endpoint: "/x", fetch });
    const result = await run(client.create(validDraft({ comment: "   " })));
    expect(Either.isLeft(result) && result.left.reason).toBe("invalid_request");
    expect(requests).toHaveLength(0);
  });

  it("posts a valid draft as JSON", async () => {
    const { fetch, requests } = fakeFetch(() => json(201, { annotation }));
    const client = createAnnotationClient({ endpoint: "/x", fetch });
    const result = await run(client.create(validDraft()));
    expect(Either.isRight(result)).toBe(true);
    expect(requests[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(requests[0]?.init?.body))).toMatchObject({
      comment: validDraft().comment,
    });
  });

  it("reports an unreachable server distinctly (e.g. a wrong LAN address)", async () => {
    const { fetch } = fakeFetch(() => Promise.reject(new TypeError("Network request failed")));
    const client = createAnnotationClient({ endpoint: "http://192.168.1.20:3000/x", fetch });
    const result = await run(client.list());
    expect(Either.isLeft(result) && result.left.reason).toBe("unreachable");
    expect(Either.isLeft(result) && result.left.message).toContain("192.168.1.20");
  });

  it("times out instead of hanging", async () => {
    const { fetch } = fakeFetch(() => new Promise<Response>(() => {}));
    const client = createAnnotationClient({ endpoint: "/x", fetch, timeout: Duration.millis(20) });
    const result = await run(client.list());
    expect(Either.isLeft(result) && result.left.reason).toBe("unreachable");
  });

  it("surfaces the server's error code and message", async () => {
    const { fetch } = fakeFetch(() =>
      json(409, { error: { code: "invalid_transition", message: "cannot move" } }),
    );
    const client = createAnnotationClient({ endpoint: "/x", fetch });
    const result = await run(client.update({ id: annotation.id, status: "open" }));
    expect(Either.isLeft(result) && result.left).toMatchObject({
      reason: "rejected",
      status: 409,
      code: "invalid_transition",
      message: "cannot move",
    });
  });

  it("rejects a 2xx response that is not an annotation payload", async () => {
    const { fetch } = fakeFetch(() => json(200, { annotations: [{ ...annotation, id: "nope" }] }));
    const client = createAnnotationClient({ endpoint: "/x", fetch });
    const result = await run(client.list());
    expect(Either.isLeft(result) && result.left.reason).toBe("invalid_response");
  });

  it("handles a 404 HTML page (API disabled) without crashing", async () => {
    const { fetch } = fakeFetch(() => new Response("Not Found", { status: 404 }));
    const client = createAnnotationClient({ endpoint: "/x", fetch });
    const result = await run(client.list());
    expect(Either.isLeft(result) && result.left).toMatchObject({ reason: "rejected", status: 404 });
  });
});

describe("annotationsEndpoint", () => {
  it("joins an origin and the dev route", () => {
    expect(annotationsEndpoint("http://192.168.1.20:3000/")).toBe(
      "http://192.168.1.20:3000/api/dev/annotations",
    );
  });
});
