import * as v from "valibot";
import { describe, expect, it } from "vitest";
import {
  collectionDeletionSchema,
  collectionUpdateSchema,
  findFieldTypeChanges,
  findRetiredFieldIds,
  newCollectionSchema,
  retireFieldIds,
} from "./collection";
import type { Field } from "./field";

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

const collectionId = "0194a000-0000-7000-8000-0000000000c1";

describe("collectionUpdateSchema", () => {
  it("ID と版のほかは省ける（省いた項目に既定値を入れない）", () => {
    const target = { id: collectionId, version: 1 };
    expect(v.parse(collectionUpdateSchema, target)).toEqual(target);
  });

  it.each([
    ["ID の省略", { version: 1 }],
    ["UUID でない ID", { id: "blogs", version: 1 }],
    ["版の省略", { id: collectionId, label: "ブログ" }],
    ["0 の版", { id: collectionId, version: 0 }],
    ["整数でない版", { id: collectionId, version: 1.5 }],
    ["形式の変更", { id: collectionId, version: 1, kind: "object" }],
    ["予約語の名前", { id: collectionId, version: 1, name: "media" }],
    ["空白だけの表示名", { id: collectionId, version: 1, label: " " }],
  ])("%s は受け付けない", (_, invalid) => {
    expect(v.is(collectionUpdateSchema, invalid)).toBe(false);
  });
});

describe("collectionDeletionSchema", () => {
  it.each([
    ["ID", { id: collectionId }, true],
    ["ID の省略", {}, false],
    ["UUID でない ID", { id: "blogs" }, false],
  ])("%s", (_, deletion, expected) => {
    expect(v.is(collectionDeletionSchema, deletion)).toBe(expected);
  });
});

const field = (id: string, type: "text" | "textarea" | "date"): Field => ({
  id,
  type,
  label: id,
  required: false,
  description: "",
});

describe("findFieldTypeChanges", () => {
  const current = [field("title", "text"), field("body", "textarea")];

  it("同じ ID で種類が違うフィールドの、新しい並びでの位置を返す", () => {
    expect(
      findFieldTypeChanges(current, [
        field("body", "text"),
        field("title", "text"),
      ]),
    ).toEqual([0]);
  });

  it("並べ替え・追加・削除・種類のほかの設定の変更は数えない", () => {
    expect(
      findFieldTypeChanges(current, [
        field("day", "date"),
        {
          id: "title",
          type: "text",
          label: "題名",
          required: true,
          description: "",
        },
      ]),
    ).toEqual([]);
  });
});

describe("findRetiredFieldIds", () => {
  it("消した ID を使っているフィールドの、新しい並びでの位置を返す", () => {
    const next = [field("title", "text"), field("day", "date")];
    expect(findRetiredFieldIds(["body", "day"], next)).toEqual([1]);
    expect(findRetiredFieldIds(["body"], next)).toEqual([]);
  });
});

describe("retireFieldIds", () => {
  const current = {
    fields: [field("title", "text"), field("body", "textarea")],
    retiredFieldIds: ["old"],
  };

  it("今回なくなったフィールドの ID を、前からの記録に足す", () => {
    expect(retireFieldIds(current, [field("title", "text")])).toEqual([
      "old",
      "body",
    ]);
  });

  it("並べ替え・追加・設定の変更では増えない", () => {
    expect(
      retireFieldIds(current, [
        field("day", "date"),
        field("body", "textarea"),
        { ...field("title", "text"), label: "題名" },
      ]),
    ).toEqual(["old"]);
  });
});
