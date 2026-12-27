import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { fieldIdSchema, fieldSchema, fieldsSchema, fieldTypes } from "./field";

const parse = (input: unknown) => v.safeParse(fieldSchema, input);

const common = { id: "title", label: "タイトル", required: false };

describe("fieldIdSchema", () => {
  it.each(["title", "eyecatch", "subTitle", "body_2", "A"])(
    "英字で始まり、英字・数字・_ だけの ID（%j）を受け付ける",
    (id) => {
      expect(v.safeParse(fieldIdSchema, id).success).toBe(true);
    },
  );

  it.each([
    "",
    "1title",
    "_title",
    "sub-title",
    "sub title",
    "タイトル",
    "a".repeat(65),
  ])("形の違う ID（%j）は受け付けない", (id) => {
    expect(v.safeParse(fieldIdSchema, id).success).toBe(false);
  });

  it.each(["constructor", "toString", "valueOf", "hasOwnProperty"])(
    "Object.prototype のプロパティ名（%s）は、値のない記事で取り違えやすいので受け付けない",
    (id) => {
      expect(v.safeParse(fieldIdSchema, id).success).toBe(false);
    },
  );

  it.each([
    "id",
    "slug",
    "locale",
    "createdAt",
    "updatedAt",
    "publishedAt",
    "revisedAt",
  ])("公開 API のシステムの項目（%s）は予約語なので受け付けない", (id) => {
    expect(v.safeParse(fieldIdSchema, id).success).toBe(false);
  });
});

describe("fieldSchema", () => {
  it("8 種類のフィールドを受け付ける", () => {
    expect(fieldTypes).toHaveLength(8);
    const inputs = [
      { type: "text", maxLength: 100 },
      { type: "textarea" },
      { type: "number", min: 0, max: 10, integer: true },
      { type: "date" },
      { type: "datetime" },
      { type: "select", options: ["お知らせ", "ブログ"] },
      { type: "boolean", required: true, default: true },
      { type: "image" },
    ];
    expect(inputs.map((input) => input.type)).toEqual([...fieldTypes]);
    for (const input of inputs) {
      expect(parse({ ...common, ...input }).success).toBe(true);
    }
  });

  it("省略できる設定に既定値を入れる（説明文は空文字、整数だけにしない）", () => {
    expect(v.parse(fieldSchema, { ...common, type: "number" })).toEqual({
      ...common,
      type: "number",
      description: "",
      integer: false,
    });
  });

  it("表示名と説明文の前後の空白を取り除く", () => {
    expect(
      v.parse(fieldSchema, {
        ...common,
        label: "  タイトル ",
        description: " 記事の題名 ",
        type: "text",
      }),
    ).toMatchObject({ label: "タイトル", description: "記事の題名" });
  });

  it.each([
    ["知らない種類", { type: "richText" }],
    ["種類がない", {}],
    ["表示名が空白だけ", { type: "text", label: "  " }],
    ["必須が真偽値でない", { type: "text", required: "yes" }],
    ["ID が予約語", { type: "text", id: "slug" }],
    ["文字数の上限が 0", { type: "text", maxLength: 0 }],
    ["文字数の上限が小数", { type: "textarea", maxLength: 1.5 }],
    ["最小が最大より大きい", { type: "number", min: 10, max: 1 }],
    ["最小が無限大", { type: "number", min: Number.POSITIVE_INFINITY }],
    ["選択肢がない", { type: "select", options: [] }],
    ["選択肢が重なる", { type: "select", options: ["a", "a"] }],
    ["選択肢が空白だけ", { type: "select", options: [" "] }],
    ["空白を取ると選択肢が重なる", { type: "select", options: [" a", "a"] }],
    ["整数だけなのに最小が小数", { type: "number", integer: true, min: 0.5 }],
    ["整数だけなのに最大が小数", { type: "number", integer: true, max: 9.5 }],
    ["任意の真偽値に既定値がある", { type: "boolean", default: false }],
    ["必須の真偽値に既定値がない", { type: "boolean", required: true }],
    ["種類に合わない設定がある", { type: "date", maxLength: 10 }],
    ["知らない項目がある", { type: "image", unknown: true }],
    ["任意のテキストに既定値がある", { type: "text", default: "題名" }],
    ["画像に既定値がある", { type: "image", required: true, default: "a" }],
  ])("%s定義は受け付けない", (_label, input) => {
    expect(parse({ ...common, ...input }).success).toBe(false);
  });

  it.each([
    ["テキスト", { type: "text", maxLength: 2 }, "題名", "長い題"],
    ["改行のあるテキスト", { type: "text" }, "題名", "題\n名"],
    ["空白だけのテキスト", { type: "text" }, "題名", "  "],
    ["テキストエリア", { type: "textarea", maxLength: 3 }, "a\nb", "a\nbc"],
    ["範囲のある数値", { type: "number", min: 1 }, 1, 0],
    ["整数だけの数値", { type: "number", integer: true }, 0, 0.5],
    ["型の違う数値", { type: "number" }, 0, "0"],
    ["日付", { type: "date" }, "2026-12-24", "2026-02-30"],
    [
      "日時",
      { type: "datetime" },
      "2026-12-24T03:00:00.000Z",
      "2026-12-24T03:00:00Z",
    ],
    [
      "セレクト",
      { type: "select", options: ["お知らせ"] },
      "お知らせ",
      "イベント",
    ],
  ])(
    "必須なら既定値を持て、条件を満たさないものは受け付けない（ADR 0033）: %s",
    (_label, settings, valid, invalid) => {
      const field = { ...common, ...settings, required: true };
      expect(parse({ ...field, default: valid })).toMatchObject({
        success: true,
        output: { default: valid },
      });
      expect(parse({ ...field, default: invalid }).issues?.[0]?.path).toEqual([
        expect.objectContaining({ key: "default" }),
      ]);
      // 既定値は、なくてもよい（公開中の記事に値があるかは、保存するときに確かめる）
      expect(parse(field).success).toBe(true);
    },
  );

  it("整数だけにしないなら、小数の最小・最大を受け付ける", () => {
    expect(
      parse({ ...common, type: "number", min: 0.5, max: 9.5 }).success,
    ).toBe(true);
  });

  it("最小と最大が同じ数値のフィールドは受け付ける", () => {
    expect(parse({ ...common, type: "number", min: 1, max: 1 }).success).toBe(
      true,
    );
  });
});

describe("fieldsSchema", () => {
  it("フィールドが 0 個の一覧も受け付ける", () => {
    expect(v.safeParse(fieldsSchema, []).success).toBe(true);
  });

  it("並び順を保つ", () => {
    const fields = v.parse(fieldsSchema, [
      { ...common, id: "b", type: "text" },
      { ...common, id: "a", type: "image" },
    ]);
    expect(fields.map((field) => field.id)).toEqual(["b", "a"]);
  });

  it("ID が重なるフィールドは受け付けない（種類が違っても）", () => {
    expect(
      v.safeParse(fieldsSchema, [
        { ...common, type: "text" },
        { ...common, type: "image" },
      ]).success,
    ).toBe(false);
  });

  it("101 個以上のフィールドは受け付けない", () => {
    const fields = Array.from({ length: 101 }, (_, index) => ({
      ...common,
      id: `f${index}`,
      type: "text",
    }));
    expect(v.safeParse(fieldsSchema, fields).success).toBe(false);
    expect(v.safeParse(fieldsSchema, fields.slice(0, 100)).success).toBe(true);
  });
});
