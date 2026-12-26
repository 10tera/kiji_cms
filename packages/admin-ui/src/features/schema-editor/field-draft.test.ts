import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import {
  buildField,
  emptyFieldDraft,
  type FieldDraft,
  fieldDraftErrors,
} from "./field-draft";

const collection: Pick<CollectionDetail, "fields" | "retiredFieldIds"> = {
  fields: [
    {
      id: "title",
      type: "text",
      label: "タイトル",
      required: true,
      description: "",
    },
  ],
  retiredFieldIds: ["summary"],
};

const draft = (values: Partial<FieldDraft>): FieldDraft => ({
  ...emptyFieldDraft,
  id: "field",
  label: "項目",
  ...values,
});

const errorsOf = (values: Partial<FieldDraft>) =>
  fieldDraftErrors(draft(values), collection);

describe("buildField", () => {
  const common = {
    id: "field",
    label: "項目",
    description: "",
    required: false,
  };

  it.each<[Partial<FieldDraft>, object]>([
    [{ type: "text" }, { type: "text" }],
    [
      { type: "textarea", maxLength: " 100 " },
      { type: "textarea", maxLength: 100 },
    ],
    [
      { type: "number", min: "-1.5", max: "１０", integer: false },
      { type: "number", min: -1.5, max: 10, integer: false },
    ],
    [
      { type: "number", min: "\u22125", max: "－1" },
      { type: "number", min: -5, max: -1, integer: false },
    ],
    [{ type: "date" }, { type: "date" }],
    [{ type: "datetime" }, { type: "datetime" }],
    [
      { type: "select", options: " お知らせ \n\n日記\n" },
      { type: "select", options: ["お知らせ", "日記"] },
    ],
    [
      { type: "boolean", default: true },
      { type: "boolean", default: true },
    ],
    [{ type: "image" }, { type: "image" }],
  ])("%j から任意のフィールドを作る", (values, expected) => {
    expect(errorsOf(values)).toBeUndefined();
    expect(buildField(draft(values))).toEqual({ ...common, ...expected });
  });

  it("選んでいない種類の設定は、入力が残っていても無視する", () => {
    const values = {
      type: "image",
      maxLength: "abc",
      options: "a\na",
    } as const;
    expect(errorsOf(values)).toBeUndefined();
    expect(buildField(draft(values))).toEqual({ ...common, type: "image" });
  });
});

describe("fieldDraftErrors", () => {
  it("何も入れていなければ、ID と表示名を求める", () => {
    expect(fieldDraftErrors(emptyFieldDraft, collection)).toMatchObject({
      id: "入力してください。",
      label: "入力してください。",
      description: undefined,
    });
  });

  it.each([
    ["title", "この ID はすでに使われています。"],
    [
      "summary",
      "前に削除したフィールドの ID なので使えません。別の ID を入力してください。",
    ],
    ["2nd", "英字で始め、英字・数字・「_」だけで入力してください。"],
    ["createdAt", "この ID は使えません。別の ID を入力してください。"],
    ["constructor", "この ID は使えません。別の ID を入力してください。"],
    ["a".repeat(65), "64 文字以内で入力してください。"],
  ])("ID が %s なら「%s」", (id, expected) => {
    expect(errorsOf({ id })?.id).toBe(expected);
  });

  it.each(["0", "-1", "1.5", "abc", "1e3"])(
    "最大文字数の %s は受け付けない",
    (maxLength) => {
      expect(errorsOf({ type: "text", maxLength })).toMatchObject({
        maxLength: "1 以上の整数で入力してください。",
      });
    },
  );

  it.each<[Partial<FieldDraft>, object]>([
    [{ min: "abc" }, { min: "数で入力してください。" }],
    [{ max: "9007199254740993" }, { max: "桁が多すぎます。" }],
    [{ min: `-${"9".repeat(400)}` }, { min: "桁が多すぎます。" }],
    [
      { min: "0.5", integer: true },
      { min: "整数だけにするときは、整数で入力してください。" },
    ],
    [{ min: "2", max: "1" }, { max: "最小値以上の数で入力してください。" }],
  ])("数値の範囲の %j は受け付けない", (values, expected) => {
    expect(errorsOf({ type: "number", ...values })).toMatchObject(expected);
  });

  it.each([
    ["", "選択肢を 1 つ以上入力してください。"],
    ["a\nb\na ", "同じ選択肢があります。"],
    ["a".repeat(101), "選択肢は 1 つ 100 文字以内で入力してください。"],
    [
      Array.from({ length: 101 }, (_, index) => index).join("\n"),
      "選択肢は 100 個までです。",
    ],
  ])("選択肢の誤りを見分ける（%#）", (options, expected) => {
    expect(errorsOf({ type: "select", options })?.options).toBe(expected);
  });
});
