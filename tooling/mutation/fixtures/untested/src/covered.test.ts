import { expect, it } from "vitest";
import { isAdult } from "./covered";

it("treats 18 as adult and 17 as not", () => {
  expect(isAdult(18)).toBe(true);
  expect(isAdult(17)).toBe(false);
});
