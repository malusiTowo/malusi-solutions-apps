import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "../proxy";

const requestFor = (pathname: string, host = "malusi.test") =>
  new NextRequest(new URL(pathname, `https://${host}/`));

it("rewrites unprefixed paths to English internally", () => {
  const response = proxy(requestFor("/services"));
  expect(response.status).toBe(200);
  expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/en\/services$/);
});

it("rewrites the home page to /en", () => {
  const response = proxy(requestFor("/"));
  expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/en$/);
});

it("redirects /en away with 308", () => {
  const response = proxy(requestFor("/en/contact"));
  expect(response.status).toBe(308);
  expect(response.headers.get("location")).toBe("https://malusi.test/contact");
});

it("passes prefixed non-English locales through", () => {
  const response = proxy(requestFor("/fr/services"));
  expect(response.status).toBe(200);
  expect(response.headers.get("x-middleware-rewrite")).toBeNull();
  expect(response.headers.get("location")).toBeNull();
});

it("rewrites an unknown two-letter prefix to a missing English path", () => {
  const response = proxy(requestFor("/de/services"));
  expect(response.status).toBe(200);
  expect(response.headers.get("x-middleware-rewrite")).toMatch(/\/en\/__missing$/);
});
