import * as v from "valibot";
import { describe, expect, it } from "vitest";
import {
  collectMediaIds,
  type ContentStage,
  createContentDataSchema,
  fillInitialValues,
  pickFields,
  storedContentDataSchema,
  toPublicData,
} from "./content-data";
import { type Field, fieldsSchema, fieldTypes } from "./field";

/** 省略できる設定を補ったフィールド定義を作る（DB から読んだものと同じ形になる） */
const defineFields = (...inputs: Record<string, unknown>[]): Field[] =>
  v.parse(
    fieldsSchema,
    inputs.map((input) => ({
      id: "value",
      label: "値",
      required: false,
      ...input,
    })),
  );

const parse = (
  fields: readonly Field[],
  data: unknown,
  stage: ContentStage = "draft",
) => v.safeParse(createContentDataSchema(fields, stage), data);

const mediaId = "0193f2a4-0000-7000-8000-000000000001";

const samples: Record<Field["type"], unknown> = {
  text: "題名",
  textarea: "1 行目\n2 行目",
  number: 1.5,
  date: "2026-12-24",
  datetime: "2026-12-24T03:00:00.000Z",
  select: "お知らせ",
  boolean: false,
  image: { mediaId, alt: "夕焼け" },
};

const settingsOf = (type: Field["type"], required = false) => ({
  type,
  required,
  ...(type === "select" && { options: ["お知らせ", "ブログ"] }),
  ...(type === "boolean" && required && { default: true }),
});

describe("createContentDataSchema", () => {
  it("8 種類の値をまとめて検証し、そのまま返す", () => {
    const fields = defineFields(
      ...fieldTypes.map((type) => ({
        ...settingsOf(type, true),
        id: type,
      })),
    );
    for (const stage of ["draft", "publish"] as const) {
      expect(parse(fields, samples, stage)).toMatchObject({
        success: true,
        output: samples,
      });
    }
  });

  it("フィールドが 0 個なら空のオブジェクトを受け付ける", () => {
    expect(parse([], {}, "publish").output).toEqual({});
  });

  it.each([[null], ["text"], [1], [undefined], [[]], [["a"]]])(
    "オブジェクトでない中身（%j）は受け付けない",
    (data) => {
      expect(parse([], data).success).toBe(false);
    },
  );

  it("定義にない項目は取り除く（消したフィールドの値が残る記事も保存・公開できる）", () => {
    const result = parse(
      defineFields({ type: "text" }),
      { value: "a", removed: "b" },
      "publish",
    );
    expect(result.success).toBe(true);
    expect(result.output).toEqual({ value: "a" });
  });

  it("エラーは、どのフィールドのものか分かる", () => {
    const fields = defineFields(
      { id: "title", type: "text" },
      { id: "price", type: "number" },
    );
    const result = parse(fields, { title: 1, price: "高い" });
    expect(result.issues?.map((issue) => v.getDotPath(issue))).toEqual([
      "title",
      "price",
    ]);
  });
});

describe("値がないとき", () => {
  describe.each(fieldTypes)("%s", (type) => {
    const optional = defineFields(settingsOf(type));
    const required = defineFields(settingsOf(type, true));

    it.each([
      ["項目がない", {}],
      ["null", { value: null }],
      ["undefined", { value: undefined }],
    ])("%s なら、必須でなければ null にそろえる", (_label, data) => {
      for (const stage of ["draft", "publish"] as const) {
        expect(parse(optional, data, stage).output).toEqual({ value: null });
      }
    });

    it.each([
      ["項目がない", {}],
      ["null", { value: null }],
      ["undefined", { value: undefined }],
    ])("%s なら、必須のときは公開だけ拒否する", (_label, data) => {
      expect(parse(required, data, "draft")).toMatchObject({
        success: true,
        output: { value: null },
      });
      const published = parse(required, data, "publish");
      expect(published.success).toBe(false);
      expect(published.issues).toHaveLength(1);
      expect(published.issues?.[0]).toMatchObject({ type: "non_nullable" });
      expect(published.issues?.[0] && v.getDotPath(published.issues[0])).toBe(
        "value",
      );
    });
  });

  it.each(["text", "textarea", "select", "date", "datetime"] as const)(
    "%s は、空文字と空白だけ（全角を含む）も値がないとみなす",
    (type) => {
      for (const value of ["", "  ", "\u3000", "\n"]) {
        expect(parse(defineFields(settingsOf(type)), { value }).output).toEqual(
          {
            value: null,
          },
        );
        const required = defineFields(settingsOf(type, true));
        expect(parse(required, { value }, "draft").success).toBe(true);
        expect(parse(required, { value }, "publish").issues).toMatchObject([
          { type: "non_nullable" },
        ]);
      }
    },
  );

  it("空白だけのテキストは、文字数の上限を超えていても値がないとみなす", () => {
    const fields = defineFields({ type: "text", maxLength: 1 });
    expect(parse(fields, { value: "   " }, "publish").output).toEqual({
      value: null,
    });
  });

  it("必須の数値の 0 と、必須の真偽値の false は値があるとみなす", () => {
    const number = defineFields({ type: "number", required: true });
    const boolean = defineFields({
      type: "boolean",
      required: true,
      default: true,
    });
    expect(parse(number, { value: 0 }, "publish").success).toBe(true);
    expect(parse(boolean, { value: false }, "publish").success).toBe(true);
  });

  it("真偽値の既定値は補わない（既定値は新しく作るときの値で、保存のたびに入れるものではない）", () => {
    const fields = defineFields({
      type: "boolean",
      required: true,
      default: true,
    });
    expect(parse(fields, {}).output).toEqual({ value: null });
  });
});

describe("値の検証", () => {
  const image = { mediaId, alt: "" };

  it.each<[string, Record<string, unknown>, unknown]>([
    ["上限ちょうどの文字数", { type: "text", maxLength: 3 }, "あいう"],
    ["前後に空白のあるテキスト", { type: "text" }, " a "],
    ["最小と同じ数", { type: "number", min: 1, max: 5 }, 1],
    ["最大と同じ数", { type: "number", min: 1, max: 5 }, 5],
    ["整数", { type: "number", integer: true }, -3],
    ["alt が空の画像（飾りの画像）", { type: "image" }, image],
  ])("%sは受け付け、値を変えない", (_label, field, value) => {
    for (const stage of ["draft", "publish"] as const) {
      expect(parse(defineFields(field), { value }, stage)).toMatchObject({
        success: true,
        output: { value },
      });
    }
  });

  it.each<[string, Record<string, unknown>, unknown]>([
    ["文字列でないテキスト", { type: "text" }, 1],
    ["改行のあるテキスト", { type: "text" }, "a\nb"],
    ["文字列でないテキストエリア", { type: "textarea" }, ["a"]],
    ["数字の文字列", { type: "number" }, "1"],
    ["NaN", { type: "number" }, Number.NaN],
    ["無限大", { type: "number" }, Number.POSITIVE_INFINITY],
    ["ない日付", { type: "date" }, "2026-02-30"],
    ["日付のフィールドの日時", { type: "date" }, "2026-12-24T03:00:00.000Z"],
    ["日時のフィールドの日付", { type: "datetime" }, "2026-12-24"],
    ["UTC でない日時", { type: "datetime" }, "2026-12-24T12:00:00.000+09:00"],
    ["文字列でないセレクト", { type: "select", options: ["a"] }, 1],
    ["真偽値の文字列", { type: "boolean" }, "true"],
    ["ID だけの画像", { type: "image" }, mediaId],
    ["alt のない画像", { type: "image" }, { mediaId }],
    ["ID が UUID でない画像", { type: "image" }, { ...image, mediaId: "a" }],
    ["知らない項目のある画像", { type: "image" }, { ...image, url: "x" }],
  ])("%sは、下書きでも公開でも受け付けない", (_label, field, value) => {
    for (const stage of ["draft", "publish"] as const) {
      expect(parse(defineFields(field), { value }, stage).success).toBe(false);
    }
  });

  it.each<[string, Record<string, unknown>, unknown]>([
    ["上限を超えるテキスト", { type: "text", maxLength: 3 }, "あいうえ"],
    ["上限を超えるテキストエリア", { type: "textarea", maxLength: 1 }, "ab"],
    ["最小より小さい数", { type: "number", min: 0 }, -1],
    ["最大より大きい数", { type: "number", max: 0 }, 1],
    ["整数だけのフィールドの小数", { type: "number", integer: true }, 1.5],
    ["選択肢にない値", { type: "select", options: ["a"] }, "b"],
  ])(
    "%sは、下書きではそのまま保存でき、公開では受け付けない",
    (_label, field, value) => {
      const fields = defineFields(field);
      expect(parse(fields, { value }, "draft")).toMatchObject({
        success: true,
        output: { value },
      });
      expect(parse(fields, { value }, "publish").success).toBe(false);
    },
  );
});

describe("storedContentDataSchema", () => {
  it("8 種類の値と null を、そのまま返す", () => {
    const data = { ...samples, empty: null };
    expect(v.parse(storedContentDataSchema, data)).toEqual(data);
  });

  it("フィールドの ID に使える prototype の値を落とさない", () => {
    const fields = defineFields({ id: "prototype", type: "text" });
    const saved = v.parse(createContentDataSchema(fields, "draft"), {
      prototype: "a",
    });
    expect(v.parse(storedContentDataSchema, saved)).toEqual({ prototype: "a" });
  });

  it.each<[string, unknown]>([
    ["オブジェクトでない中身", "text"],
    ["null の中身", null],
    ["配列の中身", ["a"]],
    ["配列の値", { value: ["a"] }],
    ["画像の形でないオブジェクト", { value: { mediaId } }],
  ])("%sは受け付けない", (_label, data) => {
    expect(v.safeParse(storedContentDataSchema, data).success).toBe(false);
  });
});

const image = (id: string) => ({ mediaId: id, alt: "" });

describe("collectMediaIds", () => {
  const otherId = "0193f2a4-0000-7000-8000-000000000002";

  it("画像の値からだけ、複数の中身にわたって重なりなく集める", () => {
    expect(
      collectMediaIds(
        { title: mediaId, cover: image(mediaId), icon: image(mediaId) },
        null,
        { cover: image(otherId), body: null, count: 1, pinned: true },
      ),
    ).toEqual([mediaId, otherId]);
  });

  it("画像がなければ空", () => {
    expect(collectMediaIds({ title: "a" }, null)).toEqual([]);
  });
});

describe("fillInitialValues", () => {
  const fields = defineFields(
    { id: "pinned", type: "boolean", required: true, default: true },
    { id: "hidden", type: "boolean" },
    { id: "title", type: "text", required: true },
    {
      id: "category",
      type: "select",
      options: ["お知らせ"],
      required: true,
      default: "お知らせ",
    },
    { id: "order", type: "number", required: true, default: 0 },
  );

  it("送られてこなかったもののうち、既定値のあるフィールドだけを埋める", () => {
    expect(fillInitialValues(fields, {})).toEqual({
      pinned: true,
      category: "お知らせ",
      order: 0,
    });
  });

  it("送られてきた値は、null でも変えない", () => {
    const data = { pinned: false, hidden: null, category: null, order: 1 };
    expect(fillInitialValues(fields, data)).toEqual(data);
  });
});

describe("pickFields", () => {
  it("消したフィールドの値を除き、あとから足したフィールドは null にする", () => {
    const fields = defineFields(
      { id: "title", type: "text" },
      { id: "added", type: "number" },
    );
    expect(pickFields(fields, { title: "a", removed: "b" })).toEqual({
      title: "a",
      added: null,
    });
  });
});

const flag = (required: boolean): Field => ({
  id: "flag",
  label: "旗",
  description: "",
  type: "boolean",
  ...(required ? { required, default: true } : { required }),
});

describe("toPublicData", () => {
  it.each([
    ["必須で値がなければ既定値", true, {}, true],
    ["必須で null なら既定値", true, { flag: null }, true],
    [
      "必須でも、保存した false は既定値で上書きしない",
      true,
      { flag: false },
      false,
    ],
    ["任意なら、値がなければ null", false, {}, null],
  ])("真偽値: %s", (_label, required, data, expected) => {
    expect(toPublicData([flag(required)], data)).toEqual({ flag: expected });
  });

  it("真偽値のほかの種類も、必須で値がなければ既定値にする。既定値がなければ null", () => {
    const fields = defineFields(
      { id: "author", type: "text", required: true, default: "編集部" },
      { id: "order", type: "number", required: true, default: 1 },
      { id: "title", type: "text", required: true },
    );
    expect(toPublicData(fields, {})).toEqual({
      author: "編集部",
      order: 1,
      title: null,
    });
    const saved = { author: "山田", order: 0, title: "題名" };
    expect(toPublicData(fields, saved)).toEqual(saved);
  });

  it("定義にない項目は返さない", () => {
    expect(toPublicData([], { removed: "a" })).toEqual({});
  });
});
