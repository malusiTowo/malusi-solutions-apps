import { describe, expect, it } from "vitest";
import { prototypesEnabled } from "./gate";

describe("prototypesEnabled", () => {
  it("is on in local dev", () => {
    expect(prototypesEnabled({ NODE_ENV: "development" })).toBe(true);
  });

  it("is off in production unless the flag is exactly 1", () => {
    expect(prototypesEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(prototypesEnabled({ NODE_ENV: "production", SITE_PROTOTYPES_ENABLED: "0" })).toBe(false);
    expect(prototypesEnabled({ NODE_ENV: "production", SITE_PROTOTYPES_ENABLED: "true" })).toBe(
      false,
    );
    expect(prototypesEnabled({ NODE_ENV: "production", SITE_PROTOTYPES_ENABLED: "1" })).toBe(true);
  });

  it("is off when the environment is unknown", () => {
    expect(prototypesEnabled({})).toBe(false);
  });
});
