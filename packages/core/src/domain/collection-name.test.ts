import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { collectionNameSchema } from "./collection-name";

const isValid = (name: unknown) =>
  v.safeParse(collectionNameSchema, name).success;

describe("collectionNameSchema", () => {
  it.each(["blogs", "news-2026", "my_posts", "a"])(
    "英小文字で始まり、英小文字・数字・-・_ だけの名前（%j）を受け付ける",
    (name) => {
      expect(isValid(name)).toBe(true);
    },
  );

  it.each([
    ["空", ""],
    ["数字で始まる", "1blogs"],
    ["- で始まる", "-blogs"],
    ["大文字を含む", "Blogs"],
    ["空白を含む", "my blogs"],
    ["/ を含む", "a/b"],
    ["日本語", "ブログ"],
    ["65 文字", "a".repeat(65)],
  ])("%s名前は受け付けない", (_label, name) => {
    expect(isValid(name)).toBe(false);
  });

  it("64 文字までは受け付ける", () => {
    expect(isValid("a".repeat(64))).toBe(true);
  });

  it("予約語（media）は受け付けない", () => {
    expect(isValid("media")).toBe(false);
  });

  it("文字列でなければ受け付けない", () => {
    expect(isValid(1)).toBe(false);
  });
});
