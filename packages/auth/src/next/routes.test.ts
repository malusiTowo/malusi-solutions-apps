import { describe, expect, it } from "vitest";
import { isPublicPath, matchesRoute } from "./routes";

const pathOf = (raw: string) => new URL(raw, "https://app.example").pathname;

describe("isPublicPath", () => {
  it("leaves sign-in, sign-up, webhooks and GraphQL public, including their subpaths", () => {
    for (const path of [
      "/sign-in",
      "/sign-in/",
      "/sign-in/factor-one",
      "/sign-up/verify-email-address",
      "/api/webhooks/clerk",
      "/api/webhooks/stripe",
      "/api/graphql",
    ]) {
      expect(isPublicPath(path)).toBe(true);
    }
  });

  it("protects siblings that only share a prefix", () => {
    for (const path of [
      "/sign-in-admin",
      "/sign-inx",
      "/sign-up-internal",
      "/api/graphql-admin",
      "/api/graphqlx",
      "/api/webhooksfoo",
      "/api/webhooks-internal/x",
      "/api",
      "/account",
    ]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });

  it("fails closed for case and doubled-slash variants", () => {
    for (const path of ["/Sign-In", "/API/graphql", "//sign-in", "/api//graphql"]) {
      expect(isPublicPath(path)).toBe(false);
    }
  });

  it("judges the normalized path, so dot segments cannot reach a protected page", () => {
    expect(isPublicPath(pathOf("/sign-in/../account"))).toBe(false);
    expect(isPublicPath(pathOf("/sign-in/%2e%2e/account"))).toBe(false);
    expect(isPublicPath(pathOf("/account/../sign-in"))).toBe(true);
  });

  it("matches extra routes exactly unless they are a subtree", () => {
    expect(isPublicPath("/", ["/"])).toBe(true);
    expect(isPublicPath("/account", ["/"])).toBe(false);
    expect(isPublicPath("/docs/intro", ["/docs/*"])).toBe(true);
    expect(isPublicPath("/docs", ["/docs/*"])).toBe(true);
    expect(isPublicPath("/docsx", ["/docs/*"])).toBe(false);
    expect(matchesRoute("/anything", "/*")).toBe(true);
  });
});
