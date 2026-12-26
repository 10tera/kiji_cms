import { expect, it } from "vitest";
import { parseNumber } from "./parse-number";

it.each([
  ["", undefined],
  ["  ", undefined],
  ["12", 12],
  [" -1.5 ", -1.5],
  ["１２", 12],
  ["－３", -3],
  ["\u22123", -3],
  ["abc", Number.NaN],
  ["1,000", Number.NaN],
  ["1e3", Number.NaN],
  ["9007199254740991", 9007199254740991],
  ["9007199254740993", Number.POSITIVE_INFINITY],
])("%j は %s になる", (text, expected) => {
  expect(parseNumber(text)).toBe(expected);
});
