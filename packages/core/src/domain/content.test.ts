import * as v from "valibot";
import { describe, expect, it } from "vitest";
import {
  type Content,
  contentListParamsSchema,
  contentStatus,
  newContentSchema,
  parsePublishedListParams,
  publishContent,
  saveDraft,
  unpublishContent,
} from "./content";

const T1 = Temporal.Instant.from("2026-12-24T00:00:00Z");
const T2 = Temporal.Instant.from("2026-12-25T00:00:00Z");
const T3 = Temporal.Instant.from("2026-12-26T00:00:00Z");
const operation = { at: T3, by: "editor-2" };
const updated = { updatedAt: T3, updatedBy: "editor-2" };

const draftOnly: Content = {
  id: "a1",
  collectionId: "c1",
  slug: "first",
  createdAt: T1,
  createdBy: "editor-1",
  locale: "ja",
  draft: { title: "下書き" },
  published: null,
  version: 1,
  updatedAt: T1,
  updatedBy: "editor-1",
  publishedAt: null,
  revisedAt: null,
};
const published: Content = {
  ...draftOnly,
  draft: null,
  published: { title: "公開中" },
  publishedAt: T1,
  revisedAt: T2,
};
const publishedWithDraft: Content = {
  ...published,
  draft: { title: "編集中" },
};
const data = { title: "新しい" };

describe("saveDraft", () => {
  it.each([
    ["下書き", draftOnly],
    ["公開中", published],
    ["公開中（下書きあり）", publishedWithDraft],
  ])(
    "%s を保存すると下書きだけが変わり、公開中の中身と公開の日時は変わらない",
    (_label, content) => {
      expect(saveDraft(content, data, operation)).toEqual({
        draft: data,
        published: content.published,
        publishedAt: content.publishedAt,
        revisedAt: content.revisedAt,
        ...updated,
      });
    },
  );
});

describe("publishContent", () => {
  it("初めて公開すると、公開日時と改訂日時の両方が入り、下書きがなくなる", () => {
    expect(publishContent(draftOnly, data, operation)).toEqual({
      draft: null,
      published: data,
      publishedAt: T3,
      revisedAt: T3,
      ...updated,
    });
  });

  it("もう一度公開すると、改訂日時だけが変わる", () => {
    expect(publishContent(publishedWithDraft, data, operation)).toEqual({
      draft: null,
      published: data,
      publishedAt: T1,
      revisedAt: T3,
      ...updated,
    });
  });
});

describe("unpublishContent", () => {
  it("公開中の中身が下書きに戻る。公開日時と改訂日時は残る", () => {
    expect(unpublishContent(published, operation)).toEqual({
      draft: published.published,
      published: null,
      publishedAt: T1,
      revisedAt: T2,
      ...updated,
    });
  });

  it("編集中の下書きがあれば、その下書きを残す", () => {
    expect(unpublishContent(publishedWithDraft, operation)).toMatchObject({
      draft: publishedWithDraft.draft,
      published: null,
    });
  });

  it("公開していなければ null を返す", () => {
    expect(unpublishContent(draftOnly, operation)).toBeNull();
  });
});

describe("contentStatus", () => {
  it.each([
    ["draft", draftOnly],
    ["published", published],
    ["published_with_draft", publishedWithDraft],
  ])("中身の有無から %s と決める", (status, content) => {
    expect(contentStatus(content)).toBe(status);
  });
});

const isValid = (input: unknown) =>
  v.safeParse(newContentSchema, input).success;

describe("newContentSchema", () => {
  const collectionId = "0194a000-0000-7000-8000-0000000000c1";

  it("コレクションの ID と中身と、あればスラッグを受け付ける", () => {
    expect(isValid({ collectionId, data: {} })).toBe(true);
    expect(isValid({ collectionId, slug: "first", data: { title: 1 } })).toBe(
      true,
    );
  });

  it.each([
    ["コレクションの ID がない", { data: {} }],
    ["コレクションの ID が UUID でない", { collectionId: "blogs", data: {} }],
    ["中身がない", { collectionId, slug: "first" }],
    ["中身が配列", { collectionId, data: [] }],
    ["中身が null", { collectionId, data: null }],
    ["スラッグの形が違う", { collectionId, slug: "First", data: {} }],
    ["知らない項目がある", { collectionId, data: {}, status: "published" }],
  ])("%s入力は受け付けない", (_label, input) => {
    expect(isValid(input)).toBe(false);
  });
});

describe("contentListParamsSchema", () => {
  it("省くと、更新が新しい順の 1 ページ目を 20 件にする", () => {
    expect(v.parse(contentListParamsSchema, {})).toEqual({
      page: 1,
      limit: 20,
      orders: { orderBy: "updatedAt", direction: "desc" },
    });
  });

  it("文字列で受け取った値を変換する", () => {
    expect(
      v.parse(contentListParamsSchema, {
        page: "3",
        limit: "100",
        orders: "publishedAt",
        status: "draft",
      }),
    ).toEqual({
      page: 3,
      limit: 100,
      orders: { orderBy: "publishedAt", direction: "asc" },
      status: "draft",
    });
  });

  it.each([
    { page: "0" },
    { page: "1.5" },
    { page: "-1" },
    { page: "" },
    { page: "1000001" },
    { limit: "101" },
    { limit: "0" },
    { orders: "title" },
    { status: "closed" },
    { page: ["1", "2"] },
  ])("%j は受け付けない", (params) => {
    expect(v.safeParse(contentListParamsSchema, params).success).toBe(false);
  });
});

describe("parsePublishedListParams", () => {
  it("省くと、公開日時が新しい順のはじめの 10 件にする", () => {
    expect(parsePublishedListParams({})).toEqual({
      ok: true,
      value: {
        locale: [],
        offset: 0,
        limit: 10,
        orders: { orderBy: "publishedAt", direction: "desc" },
      },
    });
  });

  it("上限ちょうどの offset と limit を受け付ける", () => {
    const query = { offset: "1000000", limit: "100", orders: "createdAt" };

    expect(parsePublishedListParams(query)).toEqual({
      ok: true,
      value: {
        locale: [],
        offset: 1_000_000,
        limit: 100,
        orders: { orderBy: "createdAt", direction: "asc" },
      },
    });
  });

  it("合わない項目をすべて details.issues に入れる", () => {
    expect(
      parsePublishedListParams({ offset: "1000001", limit: ["1", "2"] }),
    ).toMatchObject({
      ok: false,
      error: {
        code: "invalid_request",
        details: { issues: [{ path: ["offset"] }, { path: ["limit"] }] },
      },
    });
  });
});
