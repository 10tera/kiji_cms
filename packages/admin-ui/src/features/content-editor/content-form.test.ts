import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import {
  findPublishProblems,
  toContentData,
  toFormValues,
} from "./content-form";

const common = { required: false, description: "" };
const fields: CollectionDetail["fields"] = [
  {
    ...common,
    id: "title",
    type: "text",
    label: "タイトル",
    required: true,
    maxLength: 3,
  },
  { ...common, id: "body", type: "textarea", label: "本文" },
  { ...common, id: "price", type: "number", label: "価格", integer: true },
  {
    ...common,
    id: "pinned",
    type: "boolean",
    label: "固定",
    required: true,
    default: true,
  },
];

describe("toFormValues", () => {
  it("入力欄のある種類だけを文字列で持ち、値がなければ空文字にする", () => {
    expect(
      toFormValues(fields, { title: "題", body: null, price: 100 }),
    ).toEqual({ title: "題", body: "" });
    expect(toFormValues(fields, undefined)).toEqual({ title: "", body: "" });
  });
});

describe("toContentData", () => {
  it("入力欄のない種類の値を、元のまま残す", () => {
    expect(
      toContentData(
        fields,
        { title: "前", body: "前", price: 100, pinned: null },
        { title: "後", body: "" },
      ),
    ).toEqual({ title: "後", body: "", price: 100, pinned: null });
  });

  it("新しく作るときは、必須の真偽値の既定値を入れる", () => {
    expect(toContentData(fields, undefined, { title: "題", body: "" })).toEqual(
      { title: "題", body: "", pinned: true },
    );
  });
});

describe("findPublishProblems", () => {
  const valid = { title: "題", body: "", pinned: false };

  it("公開できる中身なら、何も返さない", () => {
    expect(findPublishProblems(fields, valid)).toEqual({
      errors: {},
      blockedBy: [],
    });
  });

  it.each([
    ["  ", "入力してください。"],
    ["長い題名", "3 文字以内で入力してください。"],
    ["題\n", "正しい値を入力してください。"],
  ])(
    "必須・文字数などの誤りを、欄ごとに日本語で返す（%j）",
    (title, message) => {
      expect(findPublishProblems(fields, { ...valid, title }).errors).toEqual({
        title: message,
      });
    },
  );

  it("入力欄のない種類の誤りは、欄の誤りと分けて返す", () => {
    const { errors, blockedBy } = findPublishProblems(fields, {
      ...valid,
      pinned: null,
    });
    expect(errors).toEqual({});
    expect(blockedBy.map(({ id }) => id)).toEqual(["pinned"]);
  });
});
