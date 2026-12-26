import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import { editField, moveField, removeField } from "./field-edits";

const fields: CollectionDetail["fields"] = [
  {
    id: "title",
    type: "text",
    label: "タイトル",
    required: true,
    description: "",
    maxLength: 50,
  },
  {
    id: "body",
    type: "textarea",
    label: "本文",
    required: false,
    description: "記事の中身",
  },
];

describe("editField", () => {
  it("表示名と説明文だけを変え、ほかの設定・ほかのフィールド・並びはそのままにする", () => {
    expect(
      editField(fields, "title", {
        label: "題名",
        description: "短めに",
        newOptions: "",
      }),
    ).toEqual([
      { ...fields[0], label: "題名", description: "短めに" },
      fields[1],
    ]);
  });

  it("説明文は空にできる", () => {
    expect(
      editField(fields, "body", {
        label: "本文",
        description: "",
        newOptions: "",
      }),
    ).toEqual([fields[0], { ...fields[1], description: "" }]);
  });

  it("前後の空白は取り、空白を足しただけなら undefined を返す", () => {
    expect(
      editField(fields, "body", {
        label: " 本文 ",
        description: "記事の中身\n",
        newOptions: "",
      }),
    ).toBeUndefined();
    expect(
      editField(fields, "title", {
        label: " 題名 ",
        description: " ",
        newOptions: "",
      }),
    ).toEqual([{ ...fields[0], label: "題名" }, fields[1]]);
  });

  describe("セレクトの選択肢", () => {
    const category: CollectionDetail["fields"][number] = {
      id: "category",
      type: "select",
      label: "分類",
      required: true,
      description: "",
      options: ["お知らせ", "日記"],
    };
    const edit = { label: "分類", description: "" };

    it("今ある選択肢をそのまま残し、最後に足す", () => {
      expect(
        editField([category, ...fields], "category", {
          ...edit,
          newOptions: " 告知 \n\nコラム\n",
        }),
      ).toEqual([
        { ...category, options: ["お知らせ", "日記", "告知", "コラム"] },
        ...fields,
      ]);
    });

    it("空の行だけなら、変わっていないとみなす", () => {
      expect(
        editField([category], "category", { ...edit, newOptions: " \n" }),
      ).toBeUndefined();
    });
  });
});

describe("moveField", () => {
  const [title, body] = fields;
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
