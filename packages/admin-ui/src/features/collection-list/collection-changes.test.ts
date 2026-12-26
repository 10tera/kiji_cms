import { describe, expect, it } from "vitest";
import { collectionChanges } from "./collection-changes";

const original = { label: "ブログ", name: "blogs", version: 3 };

describe("collectionChanges", () => {
  it("変えたものだけを、編集を始めたときの版と一緒に送る", () => {
    expect(
      collectionChanges(original, { label: "日記", name: "blogs" }),
    ).toEqual({ version: 3, label: "日記" });
    expect(
      collectionChanges(original, { label: "ブログ", name: "posts" }),
    ).toEqual({ version: 3, name: "posts" });
  });

  it("表示名の前後の空白は取る", () => {
    expect(
      collectionChanges(original, { label: " 日記 ", name: "blogs" }),
    ).toEqual({ version: 3, label: "日記" });
  });

  it("何も変わっていなければ（空白を足しただけのときも）undefined を返す", () => {
    expect(
      collectionChanges(original, { label: "ブログ ", name: "blogs" }),
    ).toBeUndefined();
  });
});
