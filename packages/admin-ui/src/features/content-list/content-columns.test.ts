import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import {
  columnFields,
  columnVisibility,
  emptyMessage,
  fieldCellImage,
  fieldCellText,
} from "./content-columns";

const common = { required: false, description: "" };
const fields: CollectionDetail["fields"] = [
  { ...common, id: "body", type: "textarea", label: "本文" },
  { ...common, id: "title", type: "text", label: "タイトル" },
  { ...common, id: "startsAt", type: "datetime", label: "開始日時" },
  { ...common, id: "cover", type: "image", label: "画像" },
  { ...common, id: "status", type: "text", label: "進み具合" },
  { ...common, id: "price", type: "number", label: "価格", integer: false },
  { ...common, id: "day", type: "date", label: "開催日" },
];

describe("columnFields", () => {
  it("見出しに使うフィールドと、一覧に出せない種類を除く", () => {
    expect(columnFields(fields).map(({ id }) => id)).toEqual([
      "cover",
      "status",
      "price",
      "day",
    ]);
  });
});

describe("columnVisibility", () => {
  it("選んでいなければ、フィールドの列は定義の順に 2 つまで出し、画像は選ぶまで出さない。ID が状態の列と同じでも区別する", () => {
    expect(columnVisibility(fields, undefined)).toEqual({
      slug: true,
      status: true,
      "field:cover": false,
      "field:status": true,
      "field:price": true,
      "field:day": false,
    });
  });

  it("選んだものを使い、あとで増えたフィールドは出さず、消えたものは捨てる", () => {
    expect(
      columnVisibility(fields, {
        slug: false,
        "field:cover": true,
        "field:day": true,
        "field:gone": true,
      }),
    ).toEqual({
      slug: false,
      status: true,
      "field:cover": true,
      "field:status": false,
      "field:price": false,
      "field:day": true,
    });
  });
});

const show = (
  field: Parameters<typeof fieldCellText>[0],
  a: number | boolean | null,
) => fieldCellText(field, { draft: { a }, published: null });

describe("fieldCellText", () => {
  const text = { ...common, id: "a", type: "text", label: "A" } as const;
  const flag = {
    ...common,
    id: "a",
    type: "boolean",
    label: "A",
    required: false,
  } as const;

  it("下書きがあれば下書きの値を出し、空でも公開中の値では補わない", () => {
    const published = { a: "公開中" };
    expect(fieldCellText(text, { draft: null, published })).toBe("公開中");
    expect(fieldCellText(text, { draft: { a: null }, published })).toBe("");
  });

  it("0 は空にしない", () => {
    expect(
      show(
        { ...common, id: "a", type: "number", label: "A", integer: false },
        0,
      ),
    ).toBe("0");
  });

  it("真偽値は、任意で値がなければ空、必須で値がなければ既定値にする", () => {
    expect([show(flag, true), show(flag, false), show(flag, null)]).toEqual([
      "オン",
      "オフ",
      "",
    ]);
    expect(show({ ...flag, required: true, default: true }, null)).toBe("オン");
  });

  it("真偽値のほかも、値がなければ既定値にし、0 も既定値にできる", () => {
    const required = { ...common, id: "a", label: "A", required: true };
    expect(show({ ...required, type: "text", default: "編集部" }, null)).toBe(
      "編集部",
    );
    expect(
      show({ ...required, type: "number", integer: true, default: 0 }, null),
    ).toBe("0");
  });
});

describe("fieldCellImage", () => {
  const field = { ...common, id: "a", type: "image", label: "A" } as const;
  const sea = { mediaId: "0194a000-0000-7000-8000-0000000000f1", alt: "海" };
  const sky = { mediaId: "0194a000-0000-7000-8000-0000000000f2", alt: "" };

  it("下書きがあれば下書きの画像を出し、なくても公開中の画像では補わない", () => {
    const published = { a: sea };
    expect(fieldCellImage(field, { draft: null, published })).toEqual(sea);
    expect(fieldCellImage(field, { draft: { a: sky }, published })).toEqual(
      sky,
    );
    expect(fieldCellImage(field, { draft: { a: null }, published })).toBeNull();
    expect(fieldCellImage(field, { draft: {}, published })).toBeNull();
  });
});

describe("emptyMessage", () => {
  it("件数と絞り込みで言い分ける", () => {
    expect(emptyMessage(0, undefined)).toBe("コンテンツはまだありません");
    expect(emptyMessage(0, "下書き")).toBe(
      "「下書き」のコンテンツはありません",
    );
    expect(emptyMessage(3, "下書き")).toBe(
      "このページにはコンテンツがありません",
    );
  });
});
