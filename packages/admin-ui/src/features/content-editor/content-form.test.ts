import { describe, expect, it } from "vitest";
import type { CollectionDetail } from "@/data/collections";
import {
  fieldHint,
  findDateTimeProblems,
  findProblems,
  hasChanges,
  selectOptions,
  toContentData as toContentDataIn,
  toFormValues as toFormValuesIn,
} from "./content-form";

const timeZone = "Asia/Tokyo";
const toFormValues = (
  definitions: CollectionDetail["fields"],
  data: Parameters<typeof toFormValuesIn>[1],
) => toFormValuesIn(definitions, data, timeZone);
const toContentData = (
  definitions: CollectionDetail["fields"],
  original: Parameters<typeof toContentDataIn>[1],
  values: Parameters<typeof toContentDataIn>[2],
) => toContentDataIn(definitions, original, values, timeZone);

const common = { required: false, description: "" } as const;
const fields: CollectionDetail["fields"] = [
  {
    ...common,
    id: "title",
    type: "text",
    label: "タイトル",
    required: true,
    maxLength: 3,
  },
  { ...common, id: "body", type: "textarea", label: "本文" },
  {
    ...common,
    id: "price",
    type: "number",
    label: "価格",
    min: 0,
    max: 100,
    integer: true,
  },
  { ...common, id: "day", type: "date", label: "開催日" },
  {
    ...common,
    id: "category",
    type: "select",
    label: "分類",
    options: ["お知らせ", "ブログ"],
  },
  {
    ...common,
    id: "pinned",
    type: "boolean",
    label: "固定",
    required: true,
    default: true,
  },
  { ...common, id: "featured", type: "boolean", label: "おすすめ" },
  { ...common, id: "hero", type: "image", label: "画像" },
  { ...common, id: "startsAt", type: "datetime", label: "開始" },
];
const hero = { mediaId: "0194a000-0000-7000-8000-0000000000f1", alt: "海" };
const startsAt = "2026-12-24T03:00:00.000Z";
const empty = {
  title: "",
  body: "",
  price: "",
  day: "",
  category: "",
  featured: "",
  hero: null,
  startsAt: { local: "", occurrence: null },
};

describe("toFormValues", () => {
  it("打つときの形で持つ。日時は CMS のタイムゾーンにする", () => {
    expect(
      toFormValues(fields, {
        title: "題",
        body: null,
        price: 100,
        day: "2026-12-24",
        category: "ブログ",
        pinned: false,
        featured: false,
        hero,
        startsAt,
      }),
    ).toEqual({
      title: "題",
      body: "",
      price: "100",
      day: "2026-12-24",
      category: "ブログ",
      pinned: false,
      featured: "false",
      hero,
      startsAt: { local: "2026-12-24T12:00", occurrence: null },
    });
  });

  it("値がなければ空文字にし、必須の真偽値は既定値にする（新しい記事でも、前からある記事でも）", () => {
    const expected = { ...empty, pinned: true };
    expect(toFormValues(fields, undefined)).toEqual(expected);
    expect(toFormValues(fields, { pinned: null, featured: null })).toEqual(
      expected,
    );
  });

  it("真偽値のほかも、値がなければ既定値にする", () => {
    const required = { ...common, required: true, label: "欄" };
    const withDefaults: CollectionDetail["fields"] = [
      { ...required, id: "author", type: "text", default: "編集部" },
      { ...required, id: "order", type: "number", integer: true, default: 0 },
    ];
    const defaults = { author: "編集部", order: "0" };
    expect(toFormValues(withDefaults, undefined)).toEqual(defaults);
    expect(toFormValues(withDefaults, { author: null })).toEqual(defaults);
    expect(toFormValues(withDefaults, { author: "山田", order: 2 })).toEqual({
      author: "山田",
      order: "2",
    });
  });
});

describe("toContentData", () => {
  it("数は数に直し、空なら null にする", () => {
    const values = { ...empty, pinned: false };
    expect(
      toContentData(fields, undefined, { ...values, price: "１２" }),
    ).toEqual({ ...values, price: 12, featured: null, startsAt: null });
    expect(toContentData(fields, { price: 5 }, values)).toEqual({
      ...values,
      price: null,
      featured: null,
      startsAt: null,
    });
  });

  it.each([
    ["", null],
    ["true", true],
    ["false", false],
  ])("任意の真偽値の欄の値 %j は %s にする", (featured, expected) => {
    expect(
      toContentData(fields, { featured: true }, { ...empty, featured }),
    ).toMatchObject({ featured: expected });
  });

  it("開いた定義にない項目の値を、元のまま残す", () => {
    expect(
      toContentData(fields, { title: "前", added: "値" }, { title: "後" }),
    ).toMatchObject({ title: "後", added: "値" });
  });

  it("日時は UTC に直す。触っていなければ、欄に出していない秒も残す", () => {
    const original = { startsAt: "2026-12-24T03:00:59.999Z" };
    const values = toFormValues(fields, original);
    expect(toContentData(fields, original, values)).toMatchObject(original);
    const changed = { local: "2026-12-24T12:01", occurrence: null };
    expect(
      toContentData(fields, original, { ...values, startsAt: changed }),
    ).toMatchObject({ startsAt: "2026-12-24T03:01:00.000Z" });
    expect(
      toContentData(fields, original, { ...values, startsAt: empty.startsAt }),
    ).toMatchObject({ startsAt: null });
  });

  it.each([1e21, 1e-7])(
    "触っていない既定値の %s は、欄の文字列に直しても元の数のまま送る",
    (value) => {
      const withDefault: CollectionDetail["fields"] = [
        {
          ...common,
          id: "price",
          label: "価格",
          type: "number",
          integer: false,
          required: true,
          default: value,
        },
      ];
      for (const original of [undefined, { price: null }]) {
        expect(
          toContentData(
            withDefault,
            original,
            toFormValues(withDefault, original),
          ),
        ).toEqual({ price: value });
      }
    },
  );

  it.each([1e21, 1e-7])(
    "欄では打てない数（%d）も、触らなければ元のまま残す",
    (price) => {
      const original = { price };
      const data = toContentData(
        fields,
        original,
        toFormValues(fields, original),
      );
      expect(data.price).toBe(price);
      expect(findProblems(fields, data, "draft")).toEqual({});
    },
  );
});

describe("findProblems", () => {
  const valid = { title: "題", pinned: false };

  it("公開できる中身なら、何も返さない", () => {
    expect(findProblems(fields, valid, "publish")).toEqual({});
  });

  it.each([
    ["title", "  ", "入力してください。"],
    ["title", "長い題名", "3 文字以内で入力してください。"],
    ["title", "題\n", "正しい値を入力してください。"],
    ["price", 1.5, "整数で入力してください。"],
    ["price", -1, "0 以上で入力してください。"],
    ["price", 101, "100 以下で入力してください。"],
    ["category", "廃止", "選択肢から選び直してください。"],
  ])(
    "公開するときは、必須や設定の条件も確かめる（%s: %j）",
    (id, value, message) => {
      const data = { ...valid, [id]: value };
      expect(findProblems(fields, data, "publish")).toEqual({
        [id]: message,
      });
    },
  );

  it.each([
    ["price", "abc", "数で入力してください。"],
    ["price", "9007199254740993", "桁が多すぎます。"],
    ["day", "2026-02-30", "正しい値を入力してください。"],
  ])(
    "保存できる形でない入力は、下書きでも誤りにする（%s: %j）",
    (id, value, message) => {
      const data = toContentData(fields, undefined, { ...valid, [id]: value });
      expect(findProblems(fields, data, "draft")).toEqual({
        [id]: message,
      });
    },
  );

  it("下書きでは、必須や設定の条件を確かめない", () => {
    const data = { title: "長い題名", price: -1.5, category: "廃止" };
    expect(findProblems(fields, data, "draft")).toEqual({});
    expect(findProblems(fields, {}, "draft")).toEqual({});
  });

  it("必須の画像がなければ、選ぶように伝える", () => {
    const required = fields.map((field) =>
      field.type === "image" ? { ...field, required: true } : field,
    );
    const data = toContentData(required, undefined, { ...valid, hero: null });
    expect(findProblems(required, data, "publish")).toEqual({
      hero: "画像を選んでください。",
    });
    // 飾りの画像では、代替テキストは空でよい
    const decorative = { ...data, hero: { ...hero, alt: "" } };
    expect(findProblems(required, decorative, "publish")).toEqual({});
  });

  it("必須の日時が空なら、公開するときだけ誤りにする", () => {
    const required = fields.map((field) =>
      field.type === "datetime" ? { ...field, required: true } : field,
    );
    const data = toContentData(required, undefined, {
      ...valid,
      startsAt: empty.startsAt,
    });
    expect(findProblems(required, data, "publish")).toEqual({
      startsAt: "入力してください。",
    });
    expect(findProblems(required, data, "draft")).toEqual({});
  });
});

describe("findDateTimeProblems", () => {
  const newYork = "America/New_York";
  const problems = (
    local: string,
    occurrence: "earlier" | "later" | null = null,
  ) => {
    const values = { startsAt: { local, occurrence } };
    const data = toContentDataIn(fields, undefined, values, newYork);
    return {
      invalid: Object.keys(findProblems(fields, data, "draft")),
      reasons: findDateTimeProblems(fields, undefined, values, newYork),
    };
  };

  it("存在しない時刻と、どちらかを選んでいない時刻は、下書きでも保存できず、理由を返す", () => {
    expect(problems("2026-03-08T02:30")).toEqual({
      invalid: ["startsAt"],
      reasons: {
        startsAt:
          "夏時間の始まりなどで時計が進むため、この時刻はありません。別の時刻を入力してください。",
      },
    });
    expect(problems("2026-11-01T01:30")).toEqual({
      invalid: ["startsAt"],
      reasons: { startsAt: "1 回目と 2 回目のどちらかを選んでください。" },
    });
  });

  it.each([
    ["", null],
    ["2026-12-24T12:00", null],
    ["2026-11-01T01:30", "later"],
  ] as const)("%j（%s）は、そのまま保存できる", (local, occurrence) => {
    expect(problems(local, occurrence)).toEqual({ invalid: [], reasons: {} });
  });

  it("保存できる年の外になる日時は、下書きでも保存できない", () => {
    expect(problems("9999-12-31T23:59")).toEqual({
      invalid: ["startsAt"],
      reasons: {},
    });
  });
});

const hints = (list: CollectionDetail["fields"]) =>
  list.map((field) => fieldHint(field, timeZone));

describe("fieldHint", () => {
  it("説明文に、設定による条件を続ける", () => {
    expect(hints(fields)).toEqual([
      "3 文字以内",
      "",
      "0 以上 100 以下 整数のみ",
      "",
      "",
      "",
      "",
      "",
      "タイムゾーン: Asia/Tokyo",
    ]);
  });

  it("数の範囲は、片方だけでも出す", () => {
    const number = {
      ...common,
      id: "n",
      type: "number",
      label: "数",
      integer: false,
    } as const;
    expect(
      hints([
        { ...number, description: "税込み", min: 0 },
        { ...number, max: 9 },
      ]),
    ).toEqual(["税込み 0 以上", "9 以下"]);
  });
});

describe("selectOptions", () => {
  const field = {
    ...common,
    id: "c",
    type: "select",
    label: "分類",
    options: ["A", "B"],
  } as const;
  const select = { ...field, options: [...field.options] };

  it("値を空にする選択肢を先頭に置く", () => {
    expect(selectOptions(select, "A").map(({ value }) => value)).toEqual([
      "",
      "A",
      "B",
    ]);
  });

  it("保存してある値が今の選択肢になければ、見えるように最後に足す", () => {
    expect(selectOptions(select, "Z").at(-1)).toEqual({
      value: "Z",
      label: "Z（今の選択肢にありません）",
    });
  });
});

describe("hasChanges", () => {
  const saved = { title: "題", pinned: false };

  it("値が 1 つでも違えば true、元に戻せば false", () => {
    expect(hasChanges({ ...saved, title: "題名" }, saved)).toBe(true);
    expect(hasChanges({ ...saved, pinned: true }, saved)).toBe(true);
    expect(hasChanges({ ...saved }, saved)).toBe(false);
  });

  it("画像は、画像か代替テキストが違うときだけ true", () => {
    const before = { hero };
    expect(hasChanges({ hero: { ...hero } }, before)).toBe(false);
    expect(hasChanges({ hero: { ...hero, alt: "空" } }, before)).toBe(true);
    expect(hasChanges({ hero: { ...hero, mediaId: "x" } }, before)).toBe(true);
    expect(hasChanges({ hero: null }, before)).toBe(true);
    expect(hasChanges(before, { hero: null })).toBe(true);
  });
  it("日時は、時刻か、2 回ある時刻のどちらかが違うときだけ true", () => {
    const value = {
      local: "2026-11-01T01:30",
      occurrence: "later",
    } as const;
    const before = { startsAt: value };
    expect(hasChanges({ startsAt: { ...value } }, before)).toBe(false);
    expect(
      hasChanges({ startsAt: { ...value, occurrence: "earlier" } }, before),
    ).toBe(true);
    expect(hasChanges({ startsAt: { ...value, local: "" } }, before)).toBe(
      true,
    );
  });
});
