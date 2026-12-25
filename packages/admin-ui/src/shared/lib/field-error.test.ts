import { FieldApi, FormApi } from "@tanstack/react-form";
import * as v from "valibot";
import { describe, expect, it } from "vitest";
import { fieldErrorView } from "./field-error";

describe("fieldErrorView", () => {
  it("触る前はエラーがあっても見せない", () => {
    expect(
      fieldErrorView({ isTouched: false, errors: [{ message: "必須です" }] }),
    ).toEqual({ invalid: false, errors: [] });
  });

  it("触ったあとはエラーを見せる", () => {
    expect(
      fieldErrorView({ isTouched: true, errors: [{ message: "必須です" }] }),
    ).toEqual({ invalid: true, errors: [{ message: "必須です" }] });
  });

  it("触ったあとでもエラーがなければ正しい扱いにする", () => {
    expect(fieldErrorView({ isTouched: true, errors: [] })).toEqual({
      invalid: false,
      errors: [],
    });
  });

  it("文字列のエラーと issue の形のエラーをそろえ、同じ文言は 1 つにまとめる", () => {
    expect(
      fieldErrorView({
        isTouched: true,
        errors: [
          "必須です",
          { message: "必須です" },
          { message: "長すぎます" },
        ],
      }),
    ).toEqual({
      invalid: true,
      errors: [{ message: "必須です" }, { message: "長すぎます" }],
    });
  });

  it("文言のないエラー（undefined・空の文字列・message のないオブジェクト）は捨てる", () => {
    expect(
      fieldErrorView({
        isTouched: true,
        errors: [undefined, null, "", { message: "" }, { code: "x" }],
      }),
    ).toEqual({ invalid: false, errors: [] });
  });
});

// TanStack Form と Valibot を組み合わせたときに、欄の状態が上の前提（送信で全部の欄が触った扱いになる、
// エラーが message を持つ issue で届く）のとおりになることを、React を使わずに確かめる
describe("TanStack Form と Valibot の組み合わせ", () => {
  const schema = v.object({
    title: v.pipe(v.string(), v.minLength(1, "タイトルを入力してください")),
    body: v.string(),
  });

  function setup() {
    const form = new FormApi({
      defaultValues: { title: "", body: "" },
      validators: { onSubmit: schema },
    });
    form.mount();
    const title = new FieldApi({ form, name: "title" });
    title.mount();
    const body = new FieldApi({ form, name: "body" });
    body.mount();
    return { form, title, body };
  }

  it("送信を試みると全部の欄が触った扱いになり、スキーマのエラーが欄に届く", async () => {
    const { form, title, body } = setup();
    expect(fieldErrorView(title.state.meta).invalid).toBe(false);

    await form.handleSubmit();

    expect(fieldErrorView(title.state.meta)).toEqual({
      invalid: true,
      errors: [{ message: "タイトルを入力してください" }],
    });
    expect(fieldErrorView(body.state.meta)).toEqual({
      invalid: false,
      errors: [],
    });
  });

  it("スキーマの変換（trim）は onSubmit の値に反映されないので、parse を通す必要がある", async () => {
    const trimmed = v.object({
      title: v.pipe(v.string(), v.trim(), v.minLength(1)),
    });
    let received: unknown;
    const form = new FormApi({
      defaultValues: { title: "" },
      validators: { onSubmit: trimmed },
      onSubmit: ({ value }) => {
        received = value;
      },
    });
    form.mount();
    const title = new FieldApi({ form, name: "title" });
    title.mount();
    title.handleChange("  記事  ");

    await form.handleSubmit();

    expect(received).toEqual({ title: "  記事  " });
    expect(v.parse(trimmed, received)).toEqual({ title: "記事" });
  });

  it("スキーマを満たせば送信できる", async () => {
    const { form, title } = setup();
    title.handleChange("はじめての記事");

    await form.handleSubmit();

    expect(form.state.isSubmitSuccessful).toBe(true);
  });
});
