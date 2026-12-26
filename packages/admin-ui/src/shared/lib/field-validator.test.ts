import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { fieldValidator } from "./field-validator";

const schema = v.pipe(
  v.string(),
  v.trim(),
  v.nonEmpty(),
  v.maxLength(5),
  v.regex(/^[a-z]+$/),
);

describe("fieldValidator", () => {
  const validate = fieldValidator(schema, { regex: "英小文字だけです。" });

  it("合っていれば undefined を返す", () => {
    expect(validate({ value: "abc" })).toBeUndefined();
  });

  it.each(["", "  "])("何も入れていなければ（%j）、入力を促す", (value) => {
    expect(validate({ value })).toBe("入力してください。");
  });

  it("長すぎれば、スキーマの上限を文言に入れる", () => {
    expect(validate({ value: "abcdef" })).toBe(
      "5 文字以内で入力してください。",
    );
  });

  it("欄ごとに渡した文言を、種類で選ぶ", () => {
    expect(validate({ value: "AB" })).toBe("英小文字だけです。");
  });

  it("文言を決めていない種類は、一般的な文言にする（英語の文言を画面に出さない）", () => {
    expect(fieldValidator(schema)({ value: "AB" })).toBe(
      "正しい値を入力してください。",
    );
  });
});
