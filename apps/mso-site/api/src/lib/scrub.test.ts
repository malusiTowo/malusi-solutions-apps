import { expect, it } from "vitest";
import { scrubEvent } from "./scrub";

it("sends the error and the page, and nothing about the visitor", () => {
  const scrubbed = scrubEvent({
    type: undefined,
    message: "Something broke",
    tags: { alert: "unexpected" },
    user: { ip_address: "203.0.113.7", email: "thandi@example.com" },
    breadcrumbs: [{ message: "typed thandi@example.com" }],
    request: {
      method: "POST",
      url: "https://malusi.test/contact?email=thandi@example.com#form",
      query_string: "email=thandi@example.com",
      data: { message: "private" },
      cookies: { session: "private" },
      headers: { "x-forwarded-for": "203.0.113.7" },
    },
  });
  expect(scrubbed).toEqual({
    type: undefined,
    message: "Something broke",
    tags: { alert: "unexpected" },
    request: { method: "POST", url: "https://malusi.test/contact" },
  });
});
