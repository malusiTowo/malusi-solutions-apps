import { describe, expect, it } from "vitest";
import { AnnotationStatuses } from "./schema";
import { availableActions, canTransition, nextStatus } from "./status";

describe("annotation status workflow", () => {
  it("resolves or dismisses an open note, and reopens either", () => {
    expect(nextStatus("open", "resolve")).toBe("resolved");
    expect(nextStatus("open", "dismiss")).toBe("dismissed");
    expect(nextStatus("resolved", "reopen")).toBe("open");
    expect(nextStatus("dismissed", "reopen")).toBe("open");
  });

  it("refuses transitions the machine does not define", () => {
    expect(nextStatus("open", "reopen")).toBeUndefined();
    expect(nextStatus("resolved", "dismiss")).toBeUndefined();
    expect(nextStatus("dismissed", "resolve")).toBeUndefined();
    expect(canTransition("resolved", "dismissed")).toBe(false);
    expect(canTransition("dismissed", "resolved")).toBe(false);
  });

  it("always allows staying put", () => {
    for (const status of AnnotationStatuses) expect(canTransition(status, status)).toBe(true);
  });

  it("offers exactly the actions the guard accepts", () => {
    expect(availableActions("open")).toEqual(["resolve", "dismiss"]);
    expect(availableActions("resolved")).toEqual(["reopen"]);
    expect(availableActions("dismissed")).toEqual(["reopen"]);
    for (const status of AnnotationStatuses) {
      for (const action of availableActions(status)) {
        const target = nextStatus(status, action);
        expect(target && canTransition(status, target)).toBe(true);
      }
    }
  });
});
