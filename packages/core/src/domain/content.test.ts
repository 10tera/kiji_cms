import { describe, expect, it } from "vitest";
import {
  type Content,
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
