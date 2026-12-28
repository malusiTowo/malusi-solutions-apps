import { describe, expect, it } from "vitest";
import { nextSessionState, nextTriageStatus } from "./index";

describe("session machine", () => {
  it("walks the happy path in order", () => {
    expect(nextSessionState("draft", { type: "START" })).toBe("collecting");
    expect(nextSessionState("collecting", { type: "ADVANCE" })).toBe("extracting");
    expect(nextSessionState("extracting", { type: "ADVANCE" })).toBe("clustering");
    expect(nextSessionState("clustering", { type: "ADVANCE" })).toBe("scoring");
    expect(nextSessionState("scoring", { type: "ADVANCE" })).toBe("ready");
  });

  it("rejects invalid transitions", () => {
    expect(nextSessionState("draft", { type: "ADVANCE" })).toBeNull();
    expect(nextSessionState("ready", { type: "CANCEL" })).toBeNull();
    expect(nextSessionState("cancelled", { type: "START" })).toBeNull();
    expect(nextSessionState("failed", { type: "ADVANCE" })).toBeNull();
  });

  it("can fail or be cancelled mid-run", () => {
    expect(nextSessionState("extracting", { type: "FAIL" })).toBe("failed");
    expect(nextSessionState("scoring", { type: "CANCEL" })).toBe("cancelled");
  });
});

describe("triage machine", () => {
  it("saves and dismisses from new or reviewing", () => {
    expect(nextTriageStatus("new", { type: "REVIEW" })).toBe("reviewing");
    expect(nextTriageStatus("reviewing", { type: "SAVE" })).toBe("saved");
    expect(nextTriageStatus("new", { type: "DISMISS", reason: "duplicate" })).toBe("dismissed");
  });

  it("undoes back to reviewing", () => {
    expect(nextTriageStatus("saved", { type: "UNDO" })).toBe("reviewing");
    expect(nextTriageStatus("dismissed", { type: "UNDO" })).toBe("reviewing");
  });

  it("rejects double decisions and undo with nothing to undo", () => {
    expect(nextTriageStatus("dismissed", { type: "DISMISS", reason: "other" })).toBeNull();
    expect(nextTriageStatus("dismissed", { type: "SAVE" })).toBeNull();
    expect(nextTriageStatus("new", { type: "UNDO" })).toBeNull();
  });
});
