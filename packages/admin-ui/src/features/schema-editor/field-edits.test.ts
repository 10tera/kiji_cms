import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import { buildField, type FieldDraft, toFieldDraft } from "./field-draft";
import { editField, moveField, removeField } from "./field-edits";

type Field = CollectionDetail["fields"][number];

const title = {
  id: "title",
  type: "text",
  label: "タイトル",
  required: true,
  description: "",
  maxLength: 50,
} satisfies Field;
const body = {
  id: "body",
  type: "textarea",
  label: "本文",
  required: false,
  description: "記事の中身",
} satisfies Field;
const fields: readonly Field[] = [title, body];

// 欄の値から作った定義は、省いた設定に undefined が入る
const rebuilt = (field: Field, values: Partial<FieldDraft> = {}) =>
  buildField({ ...toFieldDraft(field), ...values }, field);

describe("editField", () => {
  it("変えたフィールドだけを置き換え、ほかのフィールドと並びはそのままにする", () => {
    expect(
      editField(
        fields,
        rebuilt(title, { label: "題名", description: "短めに" }),
      ),
    ).toEqual([{ ...title, label: "題名", description: "短めに" }, body]);
  });

  it("説明文は空にできる", () => {
    expect(editField(fields, rebuilt(body, { description: "" }))).toEqual([
      title,
      { ...body, description: "" },
    ]);
  });

  it("前後の空白は取り、空白を足しただけなら undefined を返す", () => {
    expect(
      editField(
        fields,
        rebuilt(body, { label: " 本文 ", description: "記事の中身\n" }),
      ),
    ).toBeUndefined();
    expect(
      editField(fields, rebuilt(title, { label: " 題名 ", description: " " })),
    ).toEqual([{ ...title, label: "題名" }, body]);
  });

  it("設定を外したことも、変わったとみなす", () => {
    const { maxLength: _, ...unlimited } = title;
    expect(editField(fields, rebuilt(title, { maxLength: "" }))).toEqual([
      unlimited,
      body,
    ]);
  });

  describe("セレクトの選択肢", () => {
    const category: Field = {
      id: "category",
      type: "select",
      label: "分類",
      required: true,
      description: "",
      options: ["お知らせ", "日記"],
    };

    it("足す・消す・並べ替えることができる", () => {
      expect(
        editField(
          [category, ...fields],
          rebuilt(category, { options: "日記\n 告知 \n\nお知らせ\n" }),
        ),
      ).toEqual([
        { ...category, options: ["日記", "告知", "お知らせ"] },
        ...fields,
      ]);
      expect(
        editField([category], rebuilt(category, { options: "日記" })),
      ).toEqual([{ ...category, options: ["日記"] }]);
    });

    it("空の行を足しただけなら、変わっていないとみなす", () => {
      expect(
        editField(
          [category],
          rebuilt(category, { options: "お知らせ\n日記\n \n" }),
        ),
      ).toBeUndefined();
    });
  });

  it("もうないフィールドなら undefined を返す", () => {
    expect(
      editField([body], rebuilt(title, { label: "題名" })),
    ).toBeUndefined();
  });
});

describe("moveField", () => {
  const cover: CollectionDetail["fields"][number] = {
    id: "cover",
    type: "image",
    label: "画像",
    required: false,
    description: "",
  };
  const three = [...fields, cover];

  it("隣のフィールドと入れ替え、ほかの並びと元の一覧は変えない", () => {
    expect(moveField(three, "body", "up")).toEqual([body, title, cover]);
    expect(moveField(three, "body", "down")).toEqual([title, cover, body]);
    expect(three).toEqual([title, body, cover]);
  });

  it("端から先へは動かせず、undefined を返す", () => {
    expect(moveField(three, "title", "up")).toBeUndefined();
    expect(moveField(three, "cover", "down")).toBeUndefined();
  });

  it("ないフィールドは動かせない", () => {
    expect(moveField(three, "missing", "down")).toBeUndefined();
  });
});

describe("removeField", () => {
  it("そのフィールドだけを除き、元の一覧は変えない", () => {
    expect(removeField(fields, "title")).toEqual([fields[1]]);
    expect(fields).toHaveLength(2);
  });

  it("最後の 1 つも消せる", () => {
    expect(removeField(fields.slice(0, 1), "title")).toEqual([]);
  });

  it("もうないフィールドなら undefined を返す", () => {
    expect(removeField(fields, "missing")).toBeUndefined();
  });
});
