import { describe, expect, it } from "vitest";
import { palette, sleeves } from "./crate";

const luminance = (hex: string): number => {
  const channel = (start: number) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
};

const contrast = (one: string, other: string): number => {
  const [first, second] = [luminance(one), luminance(other)];
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
};

describe("text contrast", () => {
  it.each([
    ["ink", "ground"],
    ["muted", "ground"],
    ["gold", "ground"],
    ["ink", "teal"],
    ["ground", "gold"],
    ["ground", "orange"],
    ["ground", "ink"],
  ] as const)("%s on %s meets WCAG AA", (text, surface) => {
    expect(contrast(palette[text], palette[surface])).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(sleeves))("the %s sleeve meets WCAG AA", (_icon, { figure, ground }) => {
    expect(contrast(figure, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(Object.entries(sleeves))("the %s record shows its label", (_icon, { label }) => {
    expect(contrast(label, palette.vinyl)).toBeGreaterThan(2.5);
  });
});
