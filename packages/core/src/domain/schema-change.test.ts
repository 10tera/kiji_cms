import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { fieldsSchema } from "./field";
import {
  createSchemaChangeCheck,
  findSchemaChangeProblems,
} from "./schema-change";

type Settings = Record<string, unknown>;

const define = (...settings: Settings[]) =>
  v.parse(
    fieldsSchema,
    settings.map((setting) => ({
      id: "a",
      label: "A",
      required: false,
      ...setting,
    })),
  );

/** 1 つのフィールドを変えたときに付く新しい条件（フィールドの ID は除く） */
function conditionOf(current: Settings | undefined, next: Settings) {
  const check = createSchemaChangeCheck(
    current ? define(current) : [],
    define(next),
  );
  return check?.conditions.map(({ fieldId: _, ...condition }) => condition);
}

const text = { type: "text" };
const number = { type: "number" };
const select = { type: "select", options: ["x", "y"] };
const required = { required: true };

describe("createSchemaChangeCheck", () => {
  it.each<[string, Settings | undefined, Settings]>([
    ["必須で足す", undefined, { ...text, ...required }],
    ["必須の画像を足す", undefined, { type: "image", ...required }],
    ["任意から必須にする", text, { ...text, ...required }],
    [
      "既定値を付けて任意から必須にする（ADR 0033 の論点 3）",
      text,
      { ...text, ...required, default: "a" },
    ],
    [
      "真偽値を任意から必須にする",
      { type: "boolean" },
      { type: "boolean", ...required, default: true },
    ],
    [
      "必須のまま既定値を外す",
      { ...text, ...required, default: "a" },
      { ...text, ...required },
    ],
  ])("値を求める: %s", (_label, current, next) => {
    expect(conditionOf(current, next)).toEqual([{ required: true }]);
  });

  it.each<[string, Settings, Settings, Settings]>([
    ["最大文字数を付ける", text, { ...text, maxLength: 5 }, { maxLength: 5 }],
    [
      "最大文字数を減らす",
      { type: "textarea", maxLength: 6 },
      { type: "textarea", maxLength: 5 },
      { maxLength: 5 },
    ],
    [
      "数値の条件をすべて厳しくする",
      { ...number, min: 0, max: 9 },
      { ...number, min: 1, max: 8, integer: true },
      { min: 1, max: 8, integer: true },
    ],
    [
      "選択肢を減らして足す",
      select,
      { ...select, options: ["y", "z"] },
      { options: ["y", "z"] },
    ],
  ])("値の条件を確かめる: %s", (_label, current, next, expected) => {
    expect(conditionOf(current, next)).toEqual([expected]);
  });

  it.each<[string, Settings | undefined, Settings]>([
    ["任意で足す", undefined, { ...text, maxLength: 5 }],
    [
      "既定値を付けて必須で足す",
      undefined,
      { ...text, ...required, default: "a" },
    ],
    ["任意に戻す", { ...text, ...required }, text],
    [
      "既定値を変える",
      { ...text, ...required, default: "a" },
      { ...text, ...required, default: "b" },
    ],
    [
      "前から必須で既定値がない",
      { ...text, ...required },
      { ...text, ...required, label: "B" },
    ],
    [
      "前から必須の画像",
      { type: "image", ...required },
      { type: "image", ...required },
    ],
    [
      "最大文字数を増やす",
      { ...text, maxLength: 5 },
      { ...text, maxLength: 6 },
    ],
    ["最大文字数をなくす", { ...text, maxLength: 5 }, text],
    [
      "数値の条件を緩める",
      { ...number, min: 1, max: 8, integer: true },
      { ...number, min: 0 },
    ],
    [
      "数値の条件を変えない",
      { ...number, min: 1, integer: true },
      { ...number, min: 1, integer: true },
    ],
    [
      "選択肢を足して並べ替える",
      select,
      { ...select, options: ["z", "y", "x"] },
    ],
  ])("確かめない: %s", (_label, current, next) => {
    expect(conditionOf(current, next)).toBeUndefined();
  });

  it("フィールドを消すだけなら確かめない", () => {
    expect(createSchemaChangeCheck(define(text), [])).toBeUndefined();
  });

  it("題名には、変える前の定義で最初のテキストを使う", () => {
    const current = define(
      { ...number, id: "order" },
      { ...text, id: "title" },
      { ...text, id: "lead" },
    );
    const next = define({ ...number, id: "order", ...required });

    expect(createSchemaChangeCheck(current, next)).toEqual({
      conditions: [{ fieldId: "order", required: true }],
      titleFieldId: "title",
    });
    expect(createSchemaChangeCheck([], next)).toMatchObject({
      titleFieldId: null,
    });
  });
});

describe("findSchemaChangeProblems", () => {
  it("満たさない条件を、フィールドの順にすべて返す", () => {
    expect(
      findSchemaChangeProblems(
        [
          { fieldId: "count", min: 0, max: 5, integer: true },
          { fieldId: "title", required: true, maxLength: 3 },
          { fieldId: "lead", required: true },
          { fieldId: "kind", options: ["x"] },
        ],
        { count: -0.5, title: "😀😀", kind: "y" },
      ),
    ).toEqual([
      { fieldId: "count", reason: "min" },
      { fieldId: "count", reason: "integer" },
      { fieldId: "title", reason: "max_length" },
      { fieldId: "lead", reason: "required" },
      { fieldId: "kind", reason: "options" },
    ]);
  });

  it("ちょうどの値と、必須でないフィールドの値なしは、満たすものとする", () => {
    expect(
      findSchemaChangeProblems(
        [
          { fieldId: "count", min: 0, max: 0, integer: true },
          { fieldId: "title", maxLength: 4 },
          { fieldId: "kind", options: ["x"] },
          { fieldId: "flag", required: true },
        ],
        { count: 0, title: "😀😀", kind: null, flag: false },
      ),
    ).toEqual([]);
  });
});
