import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { localeSchema } from "./locale";

const isValid = (value: unknown) => v.safeParse(localeSchema, value).success;

describe("localeSchema", () => {
  it.each(["ja", "en", "en-US", "zh-Hant"])(
    "正規の形の言語タグ（%s）を受け付ける",
    (locale) => {
      expect(isValid(locale)).toBe(true);
    },
  );

  it.each([
    ["空の文字列", ""],
    ["大文字と小文字が正規の形と違う", "en-us"],
    ["古い言語コードの（今は he）", "iw"],
    ["区切りが _", "en_US"],
    ["言語タグでない", "日本語"],
    ["前後に空白", " ja"],
    ["文字列でない", ["ja"]],
  ])("%sもの（%j）は受け付けない", (_label, locale) => {
    expect(isValid(locale)).toBe(false);
  });
});
