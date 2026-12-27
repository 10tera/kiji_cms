import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { timeZoneSchema } from "./time-zone";

const isValid = (value: unknown) => v.safeParse(timeZoneSchema, value).success;

describe("timeZoneSchema", () => {
  it.each(["Asia/Tokyo", "America/New_York", "Asia/Kolkata", "UTC"])(
    "IANA のタイムゾーン名（%s）を受け付ける",
    (timeZone) => {
      expect(isValid(timeZone)).toBe(true);
    },
  );

  it.each([
    ["空の文字列", ""],
    ["オフセット", "+09:00"],
    ["負のオフセット", "-0500"],
    ["マイナス記号（U+2212）のオフセット", "\u221209:00"],
    ["略称", "JST"],
    ["日時の文字列", "2020-01-01T00:00[Asia/Tokyo]"],
    ["ない名前", "Asia/Nowhere"],
    ["前後に空白がある名前", " Asia/Tokyo"],
    ["文字列でない値", ["Asia/Tokyo"]],
    ["値なし", undefined],
  ])("%s（%j）は受け付けない", (_label, timeZone) => {
    expect(isValid(timeZone)).toBe(false);
  });
});
