import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import { contentTitle } from "./content-title";

const common = { required: false, description: "" };
const fields: CollectionDetail["fields"] = [
  { ...common, id: "body", type: "textarea", label: "本文" },
  { ...common, id: "title", type: "text", label: "タイトル" },
  { ...common, id: "author", type: "text", label: "著者" },
];

describe("contentTitle", () => {
  it("最初のテキストのフィールドの値を使う", () => {
    expect(
      contentTitle(fields, {
        draft: null,
        published: { body: "本文", title: "公開中", author: "山田" },
      }),
    ).toBe("公開中");
  });

  it("下書きがあれば、下書きの値を使う。空でも、公開中の値では補わない", () => {
    const published = { title: "公開中" };
    expect(
      contentTitle(fields, { draft: { title: "下書き" }, published }),
    ).toBe("下書き");
    expect(
      contentTitle(fields, { draft: { title: null }, published }),
    ).toBeNull();
  });

  it("値がなければ既定値を使う", () => {
    expect(
      contentTitle(
        [
          {
            ...common,
            id: "title",
            type: "text",
            label: "タイトル",
            required: true,
            default: "無題のお知らせ",
          },
        ],
        { draft: null, published: { title: null } },
      ),
    ).toBe("無題のお知らせ");
  });

  it("テキストのフィールドがなければ null", () => {
    expect(
      contentTitle(fields.slice(0, 1), {
        draft: { body: "本文" },
        published: null,
      }),
    ).toBeNull();
  });
});
