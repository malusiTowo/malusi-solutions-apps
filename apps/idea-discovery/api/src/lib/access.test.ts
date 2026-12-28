import { describe, expect, it } from "vitest";
import { accessMode, authorize, devLocalAllowed, parseAllowList } from "./access";

describe("access policy", () => {
  it("never allows dev-local mode in production", () => {
    expect(
      devLocalAllowed({ nodeEnv: "production", devLocalMode: "1", clerkConfigured: false }),
    ).toBe(false);
    expect(accessMode({ nodeEnv: "production", devLocalMode: "1", clerkConfigured: false })).toBe(
      "unconfigured",
    );
    expect(accessMode({ nodeEnv: "production", devLocalMode: "1", clerkConfigured: true })).toBe(
      "clerk",
    );
  });

  it("requires the explicit flag in development", () => {
    expect(
      accessMode({ nodeEnv: "development", devLocalMode: undefined, clerkConfigured: false }),
    ).toBe("unconfigured");
    expect(
      accessMode({ nodeEnv: "development", devLocalMode: "true", clerkConfigured: false }),
    ).toBe("unconfigured");
    expect(accessMode({ nodeEnv: "development", devLocalMode: "1", clerkConfigured: true })).toBe(
      "dev-local",
    );
  });

  it("authorizes only allow-listed Clerk users", () => {
    const allow = parseAllowList(" user_a , ,user_b");
    expect(allow.size).toBe(2);
    expect(authorize(null, allow)).toMatchObject({ ok: false, code: "UNAUTHENTICATED" });
    expect(authorize("user_c", allow)).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(authorize("user_a", allow)).toEqual({ ok: true, ownerId: "user_a" });
    expect(authorize("user_a", parseAllowList(""))).toMatchObject({ ok: false, code: "FORBIDDEN" });
  });
});
