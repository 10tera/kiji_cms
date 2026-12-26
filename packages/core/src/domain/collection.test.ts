import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { newCollectionSchema } from "./collection";

const input = { name: "blogs", label: "ブログ", kind: "list", fields: [] };

describe("newCollectionSchema", () => {
  it("正しい入力を受け付け、表示名の前後の空白を取り、フィールドの省略した設定に既定値を入れる", () => {
    expect(
      v.parse(newCollectionSchema, {
        ...input,
        label: " ブログ ",
        fields: [
          { id: "pinned", type: "boolean", label: "固定", required: false },
        ],
      }),
    ).toEqual({
      ...input,
      fields: [
        {
          id: "pinned",
          type: "boolean",
          label: "固定",
          required: false,
          description: "",
          default: false,
        },
      ],
    });
  });

  it.each([
    ["予約語の名前", { ...input, name: "media" }],
    ["空白だけの表示名", { ...input, label: " " }],
    ["知らない形式", { ...input, kind: "tree" }],
    ["フィールド定義の省略", { ...input, fields: undefined }],
    ["サーバーが決める項目", { ...input, version: 5 }],
  ])("%s は受け付けない", (_, invalid) => {
    expect(v.is(newCollectionSchema, invalid)).toBe(false);
  });
});
