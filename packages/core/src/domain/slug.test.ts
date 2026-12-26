import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { createRandomSlug, slugSchema } from "./slug";

const isValid = (slug: unknown) => v.safeParse(slugSchema, slug).success;

describe("slugSchema", () => {
  it.each(["kiji-start", "2026_news", "1", "a".repeat(100)])(
    "英小文字・数字・-・_ だけの 100 文字までのスラッグ（%j）を受け付ける",
    (slug) => {
      expect(isValid(slug)).toBe(true);
    },
  );

  it.each([
    ["空", ""],
    ["大文字を含む", "Kiji"],
    ["空白を含む", "kiji start"],
    ["/ を含む", "a/b"],
    ["日本語", "記事"],
    ["末尾に改行がある", "kiji\n"],
    ["101 文字の", "a".repeat(101)],
    ["文字列でない", 1],
  ])("%sスラッグは受け付けない", (_label, slug) => {
    expect(isValid(slug)).toBe(false);
  });
});

describe("createRandomSlug", () => {
  it("12 文字の、スラッグとして正しい文字列を、毎回違う値で作る", () => {
    const slugs = Array.from({ length: 100 }, () => createRandomSlug());
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z2-9]{12}$/);
      expect(isValid(slug)).toBe(true);
    }
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("どのバイトの値でも、文字に変えられる", () => {
    for (let byte = 0; byte < 256; byte++) {
      expect(createRandomSlug(new Uint8Array(12).fill(byte))).toHaveLength(12);
    }
  });

  it("乱数の長さが違えば例外にする", () => {
    expect(() => createRandomSlug(new Uint8Array(11))).toThrow(RangeError);
  });
});
