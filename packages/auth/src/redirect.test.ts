import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it("keeps same-origin paths with their query and hash", () => {
    expect(safeRedirectPath("/account?tab=keys#new")).toBe("/account?tab=keys#new");
  });

  it("refuses everything that could leave the app", () => {
    for (const value of [
      "https://evil.example/account",
      "//evil.example",
      "/\\evil.example",
      "/%2F%2Fevil.example",
      "/%5Cevil.example",
      "javascript:alert(1)",
      "account",
      "/ok\nLocation: https://evil.example",
      "",
      "/".repeat(3000),
      42,
      null,
    ]) {
      expect(safeRedirectPath(value, "/fallback")).toBe("/fallback");
    }
  });

  it("reduces an absolute URL on the app's own origin to its path, and only that origin", () => {
    const origin = "https://app.example";
    expect(safeRedirectPath("https://app.example/account?x=1", "/f", { origin })).toBe(
      "/account?x=1",
    );
    expect(safeRedirectPath("https://app.example.evil.example/account", "/f", { origin })).toBe(
      "/f",
    );
    expect(safeRedirectPath("http://app.example/account", "/f", { origin })).toBe("/f");
    expect(safeRedirectPath("https://app.example//evil.example", "/f", { origin })).toBe("/f");
    expect(safeRedirectPath("https://app.example/account", "/f")).toBe("/f");
  });
});
