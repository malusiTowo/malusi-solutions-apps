import { describe, expect, it, vi } from "vitest";
import { fieldErrorMessageEn, localizeFieldError } from "./field-errors";

describe("localizeFieldError", () => {
  it("uses the locale dictionary for known codes", () => {
    expect(localizeFieldError("name_required", { name_required: "Indiquez votre nom." })).toBe(
      "Indiquez votre nom.",
    );
  });

  it("falls back to English and reports when a known code is missing", () => {
    const onFallback = vi.fn();
    expect(localizeFieldError("name_required", {}, onFallback)).toBe(
      fieldErrorMessageEn.name_required,
    );
    expect(onFallback).toHaveBeenCalledWith("name_required");
  });

  it("passes unknown codes through without crashing", () => {
    const onFallback = vi.fn();
    expect(localizeFieldError("totally_unknown", { name_required: "x" }, onFallback)).toBe(
      "totally_unknown",
    );
    expect(onFallback).toHaveBeenCalledWith("totally_unknown");
  });
});
