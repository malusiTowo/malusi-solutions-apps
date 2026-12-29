import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailClient } from "./client";

const message = {
  from: "a@example.com",
  to: "b@example.com",
  subject: "Hello",
  react: createElement("p", null, "Hi"),
};

const stubFetch = (response: () => Response) => {
  const fetch = vi.fn(async (_url: string, _init: RequestInit) => response());
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe("sendEmail", () => {
  it("passes the idempotency key on, and only when there is one", async () => {
    const fetch = stubFetch(() => Response.json({ id: "email_1" }));
    const client = createEmailClient("re_test");
    const result = await client.sendEmail({ ...message, idempotencyKey: "key-1" });
    await client.sendEmail(message);

    expect(result).toEqual({ id: "email_1", error: null, statusCode: null });
    const keys = fetch.mock.calls.map(([, init]) =>
      new Headers(init.headers).get("idempotency-key"),
    );
    expect(keys).toEqual(["key-1", null]);
  });

  it("reports the status behind a refusal, so callers can tell what to retry", async () => {
    stubFetch(() =>
      Response.json(
        { name: "rate_limit_exceeded", message: "Too many requests", statusCode: 429 },
        { status: 429 },
      ),
    );
    expect(await createEmailClient("re_test").sendEmail(message)).toEqual({
      id: null,
      error: "Too many requests",
      statusCode: 429,
    });
  });

  it("forwards a plain-text body when one is given", async () => {
    const fetch = stubFetch(() => Response.json({ id: "email_2" }));
    await createEmailClient("re_test").sendEmail({ ...message, text: "Hi in plain text" });
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({ text: "Hi in plain text", subject: "Hello" });
  });
});
