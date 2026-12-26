import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import { editField } from "./field-edits";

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
      editField(fields, "title", { label: "題名", description: "短めに" }),
    ).toEqual([
      { ...fields[0], label: "題名", description: "短めに" },
      fields[1],
    ]);
  });

  it("説明文は空にできる", () => {
    expect(
      editField(fields, "body", { label: "本文", description: "" }),
    ).toEqual([fields[0], { ...fields[1], description: "" }]);
  });

  it("前後の空白は取り、空白を足しただけなら undefined を返す", () => {
    expect(
      editField(fields, "body", {
        label: " 本文 ",
        description: "記事の中身\n",
      }),
    ).toBeUndefined();
    expect(
      editField(fields, "title", { label: " 題名 ", description: " " }),
    ).toEqual([{ ...fields[0], label: "題名" }, fields[1]]);
  });
});
