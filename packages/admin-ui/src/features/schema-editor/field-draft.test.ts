import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import {
  buildField,
  emptyFieldDraft,
  type FieldDraft,
  fieldDraftErrors,
  fieldEditErrors,
  toFieldDraft,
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
    [{ type: "boolean" }, { type: "boolean" }],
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

describe("必須と既定値", () => {
  const common = { id: "field", label: "項目", description: "" };

  it.each<[Partial<FieldDraft>, object]>([
    [{ type: "text", default: "無題" }, { default: "無題" }],
    [{ type: "text", default: " " }, {}],
    [{ type: "textarea", default: "a\nb" }, { default: "a\nb" }],
    [
      { type: "number", default: "１０" },
      { default: 10, integer: false },
    ],
    [
      { type: "number", default: "0" },
      { default: 0, integer: false },
    ],
    [{ type: "number", default: "" }, { integer: false }],
    [{ type: "date", default: "2026-12-24" }, { default: "2026-12-24" }],
    [
      { type: "select", options: "a\nb", default: "b" },
      { options: ["a", "b"], default: "b" },
    ],
    [{ type: "boolean", default: "false" }, { default: false }],
    [{ type: "boolean", default: "true" }, { default: true }],
    [{ type: "image", default: "残った入力" }, {}],
  ])("%j から必須のフィールドを作る", (values, expected) => {
    expect(errorsOf({ ...values, required: true })).toBeUndefined();
    expect(buildField(draft({ ...values, required: true }))).toEqual({
      ...common,
      type: values.type,
      required: true,
      ...expected,
    });
  });

  it("任意なら、既定値の入力や誤りが残っていても外す", () => {
    const values = { type: "number", default: "abc" } as const;
    expect(errorsOf(values)).toBeUndefined();
    expect(buildField(draft(values))).toEqual({
      ...common,
      type: "number",
      required: false,
      integer: false,
    });
  });

  it.each<[Partial<FieldDraft>, string]>([
    [
      { type: "text", maxLength: "3", default: "😀😀" },
      "3 文字以内で入力してください。",
    ],
    [{ type: "number", default: "abc" }, "数で入力してください。"],
    [
      { type: "number", default: "0.5", integer: true },
      "整数で入力してください。",
    ],
    [
      { type: "number", default: "1", min: "2" },
      "最小値（2）以上で入力してください。",
    ],
    [
      { type: "number", default: "3", max: "2" },
      "最大値（2）以下で入力してください。",
    ],
    [
      { type: "select", options: "a", default: "b" },
      "選択肢にありません。選び直してください。",
    ],
    [{ type: "boolean", default: "" }, "既定値を選んでください。"],
    [{ type: "date", default: "12026-12-24" }, "正しい値を入力してください。"],
  ])("条件に合わない既定値の %j は受け付けない", (values, expected) => {
    expect(errorsOf({ ...values, required: true })?.default).toBe(expected);
  });
});

describe("編集", () => {
  const common = {
    id: "field",
    label: "項目",
    description: "説明",
    required: true,
  };

  it.each<CollectionDetail["fields"][number]>([
    { ...common, type: "text", maxLength: 10, default: " 無題 " },
    { ...common, type: "textarea", default: "a\r\nb" },
    // 欄の文字列からは戻せない数
    {
      ...common,
      type: "number",
      integer: false,
      min: 1e-7,
      max: 1e21,
      default: 1e20,
    },
    { ...common, type: "date", default: "2026-12-24" },
    { ...common, type: "datetime", default: "2026-12-24T00:00:00.000Z" },
    // 選択肢は、API からなら改行を含められる
    { ...common, type: "select", options: ["a\nb", "c"], default: "c" },
    { ...common, type: "boolean", required: true, default: false },
    { ...common, type: "boolean", required: false },
    { ...common, type: "image" },
  ])("%j は、触らなければ同じ定義に戻る", (field) => {
    expect(fieldEditErrors(toFieldDraft(field), field)).toBeUndefined();
    expect(buildField(toFieldDraft(field), field)).toEqual(field);
  });

  it("改行を含む選択肢は、ほかの選択肢を足したり消したりしても分かれない", () => {
    const field: CollectionDetail["fields"][number] = {
      ...common,
      type: "select",
      options: ["a\nb", "a", "c"],
    };
    const edited = (options: string) =>
      buildField({ ...toFieldDraft(field), options }, field);
    expect(edited("a\nb\na\nc\nd")).toMatchObject({
      options: ["a\nb", "a", "c", "d"],
    });
    expect(edited("c\na\nb")).toMatchObject({ options: ["c", "a\nb"] });
  });

  it("ID は確かめず、ほかの欄の誤りを返す", () => {
    const field = { ...common, type: "text" } as const;
    expect(
      fieldEditErrors({ ...toFieldDraft(field), label: " " }, field),
    ).toMatchObject({ label: "入力してください。" });
  });
});

describe("日時の既定値", () => {
  const field = {
    id: "startsAt",
    label: "開始日時",
    description: "",
    required: true,
    type: "datetime",
    default: "2026-12-24T17:00:30.000Z",
  } as const;
  const timeZone = "America/New_York";
  const edited = (
    local: string,
    occurrence: "earlier" | "later" | null = null,
  ): FieldDraft => ({
    ...toFieldDraft(field),
    defaultDateTime: { local, occurrence, timeZone },
  });

  it.each([
    ["2026-07-01T12:00", null, "2026-07-01T16:00:00.000Z"],
    ["2026-11-01T01:30", "earlier", "2026-11-01T05:30:00.000Z"],
    ["2026-11-01T01:30", "later", "2026-11-01T06:30:00.000Z"],
    // 打ち直して元の値に戻したら、欄に出していない秒も残す
    ["2026-12-24T12:00", null, field.default],
    ["", null, undefined],
  ] as const)("%s（%s）は %s にする", (local, occurrence, expected) => {
    const values = edited(local, occurrence);
    expect(fieldEditErrors(values, field)).toBeUndefined();
    expect(buildField(values, field)).toEqual({ ...field, default: expected });
  });

  it.each([
    ["2026-11-01T01:30", "1 回目と 2 回目のどちらかを選んでください。"],
    ["2026-03-08T02:30", /この時刻はありません。/],
    ["9999-12-31T23:00", "正しい値を入力してください。"],
  ])("%s は受け付けない", (local, expected) => {
    expect(fieldEditErrors(edited(local), field)?.defaultDateTime).toMatch(
      expected,
    );
  });

  it("任意にしたら、直せない入力が残っていても既定値を外す", () => {
    const values = { ...edited("2026-03-08T02:30"), required: false };
    expect(fieldEditErrors(values, field)).toBeUndefined();
    expect(buildField(values, field)).toEqual({
      ...field,
      required: false,
      default: undefined,
    });
  });

  it("任意から必須にして、既定値を決められる", () => {
    const optional = { ...field, required: false, default: undefined };
    expect(
      buildField({ ...edited("2026-12-24T12:00") }, optional),
    ).toMatchObject({ required: true, default: "2026-12-24T17:00:00.000Z" });
  });
});
