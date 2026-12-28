// リポジトリのテストの中身（ADR 0019・0025）。D1（workerd）と libSQL（Node）の両方で同じテストを流すために、
// リポジトリの束を開く関数を受け取る形にしてある（DB の制約のテストの constraint-suite.ts と同じ考え方）。呼ぶ側は次の 2 つ。
// - libSQL: packages/db/src/repositories.test.ts
// - D1: packages/adapter-cloudflare/src/repositories.workerd.test.ts
import {
  type ApiKey,
  type Collection,
  type ContentChanges,
  type ContentListQuery,
  type Editor,
  type Field,
  maxContentDataBytes,
  type Media,
  type NewContent,
  type NewFieldCondition,
  toErrorLog,
} from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import type { PublicRepositories } from "@kiji/core/public";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { rejection } from "./constraint-suite";

/** 開いたリポジトリの束。`close` は、使い終わったら閉じる必要がある DB（libSQL）だけが持つ */
export interface OpenedTestRepositories {
  repositories: Repositories;
  /** 公開 API 用の、読み取りだけの束。同じ DB を読む */
  publicRepositories: PublicRepositories;
  /** 行をまとめて用意したり、書いた結果を確かめたりするための生の SQL */
  query: (statement: string) => Promise<unknown[]>;
  close?: () => void;
}

const T1 = Temporal.Instant.from("2026-12-24T00:00:00Z");

const T2 = Temporal.Instant.from("2026-12-25T00:00:00Z");

const T3 = Temporal.Instant.from("2026-12-26T00:00:00Z");

const titleField = {
  id: "title",
  label: "タイトル",
  required: true,
  description: "",
  type: "text",
  maxLength: 100,
} satisfies Field;

const imageField = (id: string): Field => ({
  id,
  label: "画像",
  required: false,
  description: "",
  type: "image",
});

function collection(overrides: Partial<Collection> = {}): Collection {
  return {
    id: "0194a000-0000-7000-8000-0000000000c1",
    name: "blogs",
    label: "ブログ",
    kind: "list",
    fields: [titleField, imageField("cover"), imageField("icon")],
    retiredFieldIds: [],
    version: 1,
    createdAt: T1,
    updatedAt: T1,
    ...overrides,
  };
}

/** 2 つ目のコレクション（名前・形式・作った日時が違う） */
function otherCollection(): Collection {
  return collection({
    id: "0194a000-0000-7000-8000-0000000000c2",
    name: "news",
    label: "お知らせ",
    kind: "object",
    fields: [imageField("cover")],
    createdAt: T2,
    updatedAt: T2,
  });
}

function editor(overrides: Partial<Editor> = {}): Editor {
  return {
    id: "0194a000-0000-7000-8000-000000000001",
    authId: "auth-1",
    email: "a@example.com",
    role: "admin",
    createdAt: T1,
    ...overrides,
  };
}

/** `n` 番目の API キー */
function apiKey(n: number, createdAt = T1): ApiKey {
  return {
    id: `0194a000-0000-7000-8000-0000000000b${n}`,
    name: "本番サイト用",
    keyPrefix: `kiji_aaaaaaa${n}`,
    createdAt,
    revokedAt: null,
  };
}

/** `n` 番目の API キーのハッシュ */
const keyHash = (n: number) => `${n}`.repeat(64);

const mediaId = (n: number) =>
  `0194a000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;

/** `n` 番目のコンテンツ。ID・スラッグ・作った日時は `n` の順に並ぶ */
function newContent(n = 1, overrides: Partial<NewContent> = {}): NewContent {
  return {
    id: `0194a000-0000-7000-8000-0000000a000${n}`,
    collectionId: collection().id,
    slug: `post-${n}`,
    createdAt: T1.add({ minutes: n }),
    createdBy: editor().id,
    locale: "ja",
    draft: { title: `記事 ${n}` },
    ...overrides,
  };
}

/** `n` 番目のメディア。ID は `mediaId(n)` */
function mediaItem(n: number, createdAt = T1): Media {
  return {
    id: mediaId(n),
    key: `k${n}.webp`,
    filename: `写真 ${n}.webp`,
    contentType: "image/webp",
    size: 1000 + n,
    width: 1200,
    height: 630,
    createdAt,
    createdBy: editor().id,
  };
}

/** `n` 番目のメディアを使う中身 */
const cover = (n: number) => ({ cover: { mediaId: mediaId(n), alt: "" } });

/** 下書きを保存するときの書き込み */
function contentChanges(
  overrides: Partial<ContentChanges> = {},
): ContentChanges {
  return {
    draft: { title: "直した記事" },
    published: null,
    updatedAt: T2,
    updatedBy: editor().id,
    publishedAt: null,
    revisedAt: null,
    ...overrides,
  };
}

/**
 * リポジトリのテストを定義する。`open` は、編集者などの行がない DB のリポジトリの束を返す
 */
export function describeRepositories(
  name: string,
  open: () => Promise<OpenedTestRepositories>,
): void {
  describe(`リポジトリ（${name}）`, () => {
    let opened: OpenedTestRepositories;

    beforeEach(async () => {
      opened = await open();
    });

    afterEach(() => {
      opened.close?.();
    });

    // contents のテストで使う補助
    const addMedia = (...numbers: number[]) =>
      opened.query(
        `INSERT INTO media (id, key, filename, content_type, size, width, height, created_at, created_by) VALUES ${numbers
          .map(
            (n) =>
              `('${mediaId(n)}', 'k${n}.webp', 'a.webp', 'image/webp', 1, 1, 1, '2026-12-24T00:00:00.000Z', '${editor().id}')`,
          )
          .join(", ")}`,
      );
    const usages = () =>
      opened.query(
        "SELECT content_id, field_id, media_id FROM media_usages ORDER BY content_id, field_id, media_id",
      );
    /** フィールド定義を置き換える。`deletedFieldIds` は、置き換えで消えるフィールド */
    const setFields = (
      fields: Field[],
      deletedFieldIds: string[] = [],
      readVersion = 1,
    ) =>
      opened.repositories.collections.update(
        collection().id,
        {
          name: "blogs",
          label: "ブログ",
          fields,
          retiredFieldIds: deletedFieldIds,
          deletesFields: deletedFieldIds.length > 0,
          updatedAt: T2,
        },
        readVersion,
      );
    const countContents = () =>
      opened.query("SELECT id FROM contents").then((rows) => rows.length);

    /** `n` 番目の、下書きのままのコンテンツを公開した状態にする */
    const publish = (n: number, at: Temporal.Instant, keepsDraft = false) => {
      const { id, draft } = newContent(n);
      return opened.repositories.contents.update(
        id,
        "ja",
        contentChanges({
          draft: keepsDraft ? draft : null,
          published: draft,
          updatedAt: at,
          publishedAt: at,
          revisedAt: at,
        }),
        1,
      );
    };

    /** `n` 番目の記事を、この中身で公開する */
    const addPublished = async (
      n: number,
      data: NewContent["draft"],
      at = T2,
      keepsDraft = false,
    ) => {
      await opened.repositories.contents.insert(newContent(n, { draft: data }));
      await opened.repositories.contents.update(
        newContent(n).id,
        "ja",
        contentChanges({
          draft: keepsDraft ? { title: "下書きの題名" } : null,
          published: data,
          updatedAt: at,
          publishedAt: at,
          revisedAt: at,
        }),
        1,
      );
    };
    /** 新しい条件を付けて、コレクションを変える */
    const changeSchema = (...conditions: NewFieldCondition[]) =>
      opened.repositories.collections.update(
        collection().id,
        {
          name: "blogs",
          label: "変えた",
          fields: [],
          retiredFieldIds: [],
          deletesFields: false,
          check: { conditions, titleFieldId: "title" },
          updatedAt: T3,
        },
        1,
      );

    /** 一覧のスラッグの並びと総件数 */
    const listContents = async (overrides: Partial<ContentListQuery> = {}) => {
      const page = await opened.repositories.contents.list({
        collectionId: collection().id,
        locale: "ja",
        omitFieldIds: [],
        orderBy: "createdAt",
        direction: "asc",
        limit: 10,
        offset: 0,
        ...overrides,
      });
      return {
        slugs: page.contents.map((content) => content.slug),
        totalCount: page.totalCount,
      };
    };

    /** 公開用の束で、公開中のコンテンツを引く */
    const findPublished = (
      slug: string | null = "post-1",
      locale = "ja",
      collectionId = collection().id,
    ) =>
      opened.publicRepositories.contents.findPublished(
        collectionId,
        slug,
        locale,
      );

    /** 設定を書く。`value` は JSON の文字列。マイグレーションで入った行があれば置き換える */
    const setSetting = (key: string, value: string) =>
      opened.query(
        `INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('${key}', '${value}', '2026-12-24T00:00:00.000Z')`,
      );

    describe("editors", () => {
      it("登録した編集者を authId で引ける（日時は Temporal で戻る）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        const found = await editors.findByAuthId("auth-1");

        expect(found).toEqual(editor());
        expect(found?.createdAt.equals(T1)).toBe(true);
      });

      it("いない authId なら null を返す", async () => {
        expect(
          await opened.repositories.editors.findByAuthId("nobody"),
        ).toBeNull();
      });

      it("同じ authId の編集者がいれば、登録しても何もしない（先にいた編集者が残る）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        await editors.insertIfAbsent(
          editor({
            id: "0194a000-0000-7000-8000-000000000002",
            email: "b@example.com",
          }),
        );

        expect(await editors.findByAuthId("auth-1")).toEqual(editor());
      });

      // メモリ上の libSQL も Miniflare の D1 も文を 1 つずつ流すので、本当の同時実行は再現できない。
      // ここでは、2 つ目の登録が ON CONFLICT で無視され、どちらの順でも編集者が 1 人になることを確かめる
      it("同じ authId の登録が同時に来ても、編集者は 1 人になる", async () => {
        const { editors } = opened.repositories;

        await Promise.all([
          editors.insertIfAbsent(editor()),
          editors.insertIfAbsent(
            editor({ id: "0194a000-0000-7000-8000-000000000002" }),
          ),
        ]);

        const found = await editors.findByAuthId("auth-1");
        expect([
          "0194a000-0000-7000-8000-000000000001",
          "0194a000-0000-7000-8000-000000000002",
        ]).toContain(found?.id);
      });

      it("id が衝突したときは無視せずに失敗する（authId の衝突だけを無視する）", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());

        expect(
          await rejection(editors.insertIfAbsent(editor({ authId: "auth-2" }))),
        ).toMatch(/UNIQUE constraint failed: editors\.id/);
      });

      // Drizzle がエラーの形を変えて、値がログに漏れるようになったら、ここと下のコンテンツの保存で気づく（ADR 0031）
      it("登録の失敗をログに残す形にすると、SQL と原因は残り、渡した値は残らない", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());
        const error: unknown = await editors
          .insertIfAbsent(
            editor({ authId: "secret-auth", email: "secret@example.com" }),
          )
          .catch((failure: unknown) => failure);

        const log = JSON.stringify(toErrorLog(error));

        expect(log).toMatch(/insert into .*editors/);
        expect(log).toMatch(/UNIQUE constraint failed: editors\.id/);
        expect(log).not.toContain("secret");
      });

      it("メールアドレスを変えられる。ほかの編集者は変わらない", async () => {
        const { editors } = opened.repositories;
        await editors.insertIfAbsent(editor());
        const other = editor({
          id: "0194a000-0000-7000-8000-000000000002",
          authId: "auth-2",
          email: "other@example.com",
        });
        await editors.insertIfAbsent(other);

        await editors.updateEmail(editor().id, "new@example.com");

        expect(await editors.findByAuthId("auth-1")).toEqual(
          editor({ email: "new@example.com" }),
        );
        expect(await editors.findByAuthId("auth-2")).toEqual(other);
      });
    });

    describe("collections", () => {
      it("作ったコレクションを名前で引ける（フィールド定義と日時も戻る）", async () => {
        const { collections } = opened.repositories;
        expect(await collections.insert(collection())).toEqual({
          ok: true,
          value: undefined,
        });

        const found = await collections.findByName("blogs");

        expect(found).toEqual(collection());
        expect(found?.createdAt.equals(T1)).toBe(true);
      });

      it("いない名前なら null を返す", async () => {
        expect(
          await opened.repositories.collections.findByName("nothing"),
        ).toBeNull();
      });

      it("一覧は作った順に返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(otherCollection());
        await collections.insert(collection());

        const listed = await collections.list();

        expect(listed.map((item) => item.name)).toEqual(["blogs", "news"]);
      });

      it("同じ名前のコレクションは作れず、name_taken を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());

        const result = await collections.insert(
          collection({ id: "0194a000-0000-7000-8000-0000000000c9" }),
        );

        expect(result).toEqual({ ok: false, error: { code: "name_taken" } });
        expect(await collections.list()).toHaveLength(1);
      });

      it("名前・表示名・フィールド定義・消したフィールドの ID を変え、版を 1 つ進めて、変えたあとのコレクションを返す（形式と作った日時は変わらない）", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        const changes = {
          name: "posts",
          label: "記事",
          fields: [
            titleField,
            { ...titleField, id: "body", type: "textarea" as const },
          ],
          retiredFieldIds: ["summary"],
          deletesFields: false,
          updatedAt: T2,
        };

        const result = await collections.update(collection().id, changes, 1);

        const { deletesFields: _, ...saved } = changes;
        const expected = collection({ ...saved, version: 2 });
        expect(result).toEqual({ ok: true, value: expected });
        expect(await collections.findByName("posts")).toEqual(expected);
        expect(await collections.findByName("blogs")).toBeNull();
      });

      it("読んだあとでほかの人が先に更新していれば version_conflict を返し、何も変えない", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        const changes = {
          name: "blogs",
          label: "1 人目",
          fields: [],
          retiredFieldIds: [],
          deletesFields: false,
          updatedAt: T2,
        };
        await collections.update(collection().id, changes, 1);

        const result = await collections.update(
          collection().id,
          { ...changes, label: "2 人目" },
          1,
        );

        expect(result).toEqual({
          ok: false,
          error: { code: "version_conflict" },
        });
        expect(await collections.findByName("blogs")).toMatchObject({
          label: "1 人目",
          version: 2,
        });
      });

      it("ほかのコレクションと同じ名前には変えられず、name_taken を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());

        const result = await collections.update(
          collection().id,
          {
            name: "news",
            label: "ブログ",
            fields: [],
            retiredFieldIds: [],
            deletesFields: false,
            updatedAt: T2,
          },
          1,
        );

        expect(result).toEqual({ ok: false, error: { code: "name_taken" } });
        expect(await collections.findByName("blogs")).toEqual(collection());
      });

      it("DB の制約に反する値で更新しようとしたときは、版の食い違いなどにせず例外にし、何も変えない", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());

        expect(
          await rejection(
            collections.update(
              collection().id,
              {
                name: "blogs",
                // @ts-expect-error 型の上では渡せない値で、版の食い違いと名前の重なりのほかのエラーを起こす
                label: null,
                fields: [],
                retiredFieldIds: [],
                deletesFields: false,
                updatedAt: T2,
              },
              1,
            ),
          ),
        ).toMatch(/NOT NULL constraint failed/);
        expect(await collections.findByName("blogs")).toEqual(collection());
      });

      it("読んだあとで消されていれば not_found を返す", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.delete(collection().id);

        const result = await collections.update(
          collection().id,
          {
            name: "blogs",
            label: "ブログ",
            fields: [],
            retiredFieldIds: [],
            deletesFields: false,
            updatedAt: T2,
          },
          1,
        );

        expect(result).toEqual({ ok: false, error: { code: "not_found" } });
      });

      it("消したコレクションは引けなくなり、ほかのコレクションは残る。ないものを消しても失敗しない", async () => {
        const { collections } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());

        await collections.delete(collection().id);
        await collections.delete(collection().id);

        expect(await collections.findByName("blogs")).toBeNull();
        expect(await collections.findByName("news")).toEqual(otherCollection());
      });
    });

    describe("公開中の記事と食い違うスキーマの変更（ADR 0033）", () => {
      beforeEach(async () => {
        await opened.repositories.editors.insertIfAbsent(editor());
        await opened.repositories.collections.insert(collection());
      });

      it.each<
        [
          string,
          Omit<NewFieldCondition, "fieldId">,
          NewContent["draft"][string][],
          NewContent["draft"][string][],
        ]
      >([
        ["required", { required: true }, [null], ["a", 0, false]],
        [
          "max_length",
          { maxLength: 3 },
          // 絵文字は 2 文字と数える。NUL のあとも数える
          ["あいうえ", "😀😀", "a\u0000bc"],
          ["あいう", "😀a", "a\u0000b", "\\u0", null],
        ],
        ["min", { min: 0.5 }, [0.4, -1], [0.5, 1, null]],
        ["max", { max: 1e-7 }, [1, 2e-7], [1e-7, 0, null]],
        ["integer", { integer: true }, [0.5, -1.5], [1, 0, 1e21, null]],
        ["options", { options: ["x", "y"] }, ["z", "X"], ["x", "y", null]],
      ])(
        "%s の条件を、満たさない記事があれば断り、満たす記事だけなら変える",
        async (reason, condition, bad, good) => {
          const values = [...bad, ...good];
          for (const [index, value] of values.entries()) {
            // oxlint-disable-next-line no-await-in-loop -- 1 つの接続に順に書く
            await addPublished(index + 1, { a: value });
          }

          const rejected = await changeSchema({ fieldId: "a", ...condition });

          expect(rejected).toMatchObject({
            ok: false,
            error: {
              code: "schema_change_rejected",
              details: {
                // 更新日時が同じなので、ID の逆の順
                contents: bad.map((_, index) => ({
                  id: newContent(bad.length - index).id,
                  problems: [{ fieldId: "a", reason }],
                })),
                contentCount: bad.length,
              },
            },
          });
          for (const index of bad.keys()) {
            // oxlint-disable-next-line no-await-in-loop -- 1 つの接続に順に書く
            await opened.repositories.contents.delete(newContent(index + 1).id);
          }
          expect(
            await changeSchema({ fieldId: "a", ...condition }),
          ).toMatchObject({
            ok: true,
            value: { label: "変えた", version: 2 },
          });
        },
      );

      it("合わない記事を、公開中の題名・スラッグ・状態・すべての理由と一緒に、更新が新しい順に返す。何も変えない", async () => {
        await addPublished(1, { title: "古い記事", b: 2 }, T2);
        await addPublished(2, { b: 9 }, T3, true);
        await addPublished(3, { title: "合う記事", a: "x", b: 1 }, T3);

        const result = await changeSchema(
          { fieldId: "a", required: true },
          { fieldId: "b", max: 5 },
        );

        expect(result).toEqual({
          ok: false,
          error: {
            code: "schema_change_rejected",
            details: {
              contents: [
                {
                  id: newContent(2).id,
                  slug: "post-2",
                  locale: "ja",
                  status: "published_with_draft",
                  title: null,
                  problems: [
                    { fieldId: "a", reason: "required" },
                    { fieldId: "b", reason: "max" },
                  ],
                },
                {
                  id: newContent(1).id,
                  slug: "post-1",
                  locale: "ja",
                  status: "published",
                  title: "古い記事",
                  problems: [{ fieldId: "a", reason: "required" }],
                },
              ],
              contentCount: 2,
            },
          },
        });
        expect(
          await opened.repositories.collections.findByName("blogs"),
        ).toEqual(collection());
      });

      it("下書きだけの記事と、ほかのコレクションの記事は確かめない", async () => {
        const { collections, contents } = opened.repositories;
        await contents.insert(newContent(1, { draft: { title: "下書き" } }));
        await collections.insert(otherCollection());
        await addPublished(2, { title: "公開中" });
        await opened.query(
          `UPDATE contents SET collection_id = '${otherCollection().id}' WHERE id = '${newContent(2).id}'`,
        );

        expect(
          await changeSchema({ fieldId: "a", required: true }),
        ).toMatchObject({
          ok: true,
        });
      });

      it("一覧は 100 件までを返し、総件数は全部を数える。SQL だけでは決められない文字数でも同じ", async () => {
        // 決められない記事は 500 件ずつ読むので、2 回に分かれる件数にする。最初と最後の記事だけが条件を満たす
        const numbers =
          "WITH RECURSIVE numbers(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM numbers WHERE n < 503)";
        const at = "2026-12-24T00:00:00.000Z";
        await opened.query(
          `${numbers} INSERT INTO contents (id, collection_id, slug, created_at, created_by) SELECT printf('a%04d', n), '${collection().id}', 'post-' || n, '${at}', '${editor().id}' FROM numbers`,
        );
        await opened.query(
          `${numbers} INSERT INTO content_locales (content_id, locale, published_data, updated_at, updated_by, published_at, revised_at) SELECT printf('a%04d', n), 'ja', json_object('a', iif(n IN (1, 503), '😀', '😀😀')), '${at}', '${editor().id}', '${at}', '${at}' FROM numbers`,
        );

        const result = await changeSchema({ fieldId: "a", maxLength: 3 });

        if (result.ok || result.error.code !== "schema_change_rejected") {
          throw new Error("断られていない");
        }
        expect(result.error.details).toMatchObject({ contentCount: 501 });
        expect(result.error.details).toHaveProperty("contents.length", 100);
      });

      it("条件がフィールドの数の上限まであっても確かめられる", async () => {
        await addPublished(1, { f99: "z" });
        const conditions = Array.from({ length: 100 }, (_, index) => ({
          fieldId: `f${index}`,
          options: ["x", "y"],
        }));

        expect(await changeSchema(...conditions)).toMatchObject({
          error: { details: { contentCount: 1 } },
        });
      });

      it("先にほかの人が更新していれば、記事が満たしていても version_conflict を返す", async () => {
        await setFields([titleField]);

        expect(await changeSchema({ fieldId: "a", required: true })).toEqual({
          ok: false,
          error: { code: "version_conflict" },
        });
      });

      it("公開は、検証したあとでコレクションが変わっていれば collection_changed、記事が変わっていれば version_conflict を返し、何も変えない", async () => {
        const { contents } = opened.repositories;
        const { id } = newContent();
        await contents.insert(newContent());
        await setFields([titleField]);
        const changes = contentChanges({
          draft: null,
          published: { title: "公開" },
          publishedAt: T2,
          revisedAt: T2,
        });

        expect(await contents.publish(id, "ja", changes, 1, 1)).toEqual({
          ok: false,
          error: { code: "collection_changed" },
        });
        expect(await contents.publish(id, "ja", changes, 2, 2)).toEqual({
          ok: false,
          error: { code: "version_conflict" },
        });
        expect(
          await contents.findById(collection().id, id, "ja"),
        ).toMatchObject({ published: null, version: 1 });
        expect(await contents.publish(id, "ja", changes, 1, 2)).toMatchObject({
          ok: true,
        });
      });
    });

    describe("contents", () => {
      beforeEach(async () => {
        const { editors, collections } = opened.repositories;
        await editors.insertIfAbsent(editor());
        await collections.insert(collection());
        await collections.insert(otherCollection());
      });

      describe("作成と 1 件の取得", () => {
        it("下書きとして作り、ID で引ける（版は 1、更新日時と更新者は作ったときと同じ）", async () => {
          const { contents } = opened.repositories;
          const created = newContent();
          expect(await contents.insert(created)).toEqual({
            ok: true,
            value: undefined,
          });

          const found = await contents.findById(
            created.collectionId,
            created.id,
            "ja",
          );

          expect(found).toEqual({
            ...created,
            published: null,
            version: 1,
            updatedAt: created.createdAt,
            updatedBy: created.createdBy,
            publishedAt: null,
            revisedAt: null,
          });
          expect(found?.createdAt.equals(created.createdAt)).toBe(true);
        });

        it("ない ID・ほかのコレクション・中身のないロケールなら null を返す", async () => {
          const { contents } = opened.repositories;
          const { id, collectionId } = newContent();
          await contents.insert(newContent());

          expect(
            await contents.findById(collectionId, newContent(2).id, "ja"),
          ).toBeNull();
          expect(
            await contents.findById(otherCollection().id, id, "ja"),
          ).toBeNull();
          expect(await contents.findById(collectionId, id, "en")).toBeNull();
        });

        it("同じコレクションに同じスラッグでは作れず、slug_taken を返す。ほかのコレクションなら作れる", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent(1));

          expect(
            await contents.insert(newContent(2, { slug: "post-1" })),
          ).toEqual({ ok: false, error: { code: "slug_taken" } });
          expect(
            await contents.insert(
              newContent(3, {
                slug: "post-1",
                collectionId: otherCollection().id,
              }),
            ),
          ).toMatchObject({ ok: true });
          expect(await countContents()).toBe(2);
        });

        it("スラッグのないコンテンツ（オブジェクト形式）は 1 件だけ作れ、2 件目は content_exists を返す", async () => {
          const { contents } = opened.repositories;
          const object = { collectionId: otherCollection().id, slug: null };
          expect(await contents.insert(newContent(1, object))).toMatchObject({
            ok: true,
          });

          expect(await contents.insert(newContent(2, object))).toEqual({
            ok: false,
            error: { code: "content_exists" },
          });
          expect(await countContents()).toBe(1);
        });

        it("中身の画像を、フィールドごとに使用箇所として記録する", async () => {
          await addMedia(1, 2, 3);
          await opened.repositories.contents.insert(
            newContent(1, {
              draft: {
                cover: { mediaId: mediaId(2), alt: "表紙" },
                icon: { mediaId: mediaId(1), alt: "" },
                // 今の定義にないフィールドの値は記録しない（ADR 0026）
                old: { mediaId: mediaId(3), alt: "" },
              },
            }),
          );

          const contentId = newContent().id;
          expect(await usages()).toEqual([
            { content_id: contentId, field_id: "cover", media_id: mediaId(2) },
            { content_id: contentId, field_id: "icon", media_id: mediaId(1) },
          ]);
        });

        // D1 は 1 つの文のパラメータが 100 個までなので、フィールドの上限（100 個）まで画像があっても書けることを確かめる
        it("画像が 100 枚あっても作れる", async () => {
          const numbers = Array.from({ length: 100 }, (_, index) => index + 1);
          await addMedia(...numbers);
          await setFields(numbers.map((n) => imageField(`f${n}`)));
          const draft = Object.fromEntries(
            numbers.map((n) => [`f${n}`, { mediaId: mediaId(n), alt: "" }]),
          );

          expect(
            await opened.repositories.contents.insert(newContent(1, { draft })),
          ).toMatchObject({ ok: true });
          expect(await usages()).toHaveLength(100);
        });

        it("メディア一覧にない画像があれば、その ID と media_not_found を返し、何も残さない", async () => {
          await addMedia(1);
          const result = await opened.repositories.contents.insert(
            newContent(1, {
              draft: {
                cover: { mediaId: mediaId(1), alt: "" },
                icon: { mediaId: mediaId(2), alt: "" },
              },
            }),
          );

          expect(result).toEqual({
            ok: false,
            error: {
              code: "media_not_found",
              details: { mediaIds: [mediaId(2)] },
            },
          });
          expect(await countContents()).toBe(0);
          expect(await usages()).toEqual([]);
        });

        it("コレクションが消されていれば not_found を返す", async () => {
          const { contents, collections } = opened.repositories;
          await collections.delete(collection().id);

          expect(await contents.insert(newContent())).toEqual({
            ok: false,
            error: { code: "not_found" },
          });
        });

        it("いない編集者で作ろうとしたときは、予想できる失敗にせず例外にする", async () => {
          expect(
            await rejection(
              opened.repositories.contents.insert(
                newContent(1, { createdBy: "nobody" }),
              ),
            ),
          ).toMatch(/FOREIGN KEY constraint failed/);
        });
      });

      describe("一覧", () => {
        beforeEach(async () => {
          const { contents } = opened.repositories;
          for (const n of [2, 1, 3]) await contents.insert(newContent(n));
          await contents.insert(
            newContent(4, { collectionId: otherCollection().id }),
          );
        });

        it("コレクションの中のものだけを、1 件の取得と同じ形で返す", async () => {
          const { contents } = opened.repositories;
          const { collectionId, id } = newContent(1);
          const page = await contents.list({
            collectionId,
            locale: "ja",
            omitFieldIds: [],
            orderBy: "createdAt",
            direction: "asc",
            limit: 1,
            offset: 0,
          });

          expect(page).toEqual({
            contents: [await contents.findById(collectionId, id, "ja")],
            totalCount: 3,
          });
        });

        it("指定した項目を下書きと公開中の中身から省き、ほかの値は変えない", async () => {
          const { contents } = opened.repositories;
          const { collectionId, id } = newContent(1);
          const kept = {
            title: '改行\nと "引用符" と \\ と 😀 と \ud800',
            // 桁の多い小数や大きな数が、SQL を通して丸められない
            ratio: 0.1 + 0.2,
            huge: 1.7976931348623157e308,
            flag: true,
            empty: null,
            ...cover(1),
          };
          const data = { ...kept, body: "本文", old: "消したフィールド" };
          await opened.repositories.media.insert(mediaItem(1));
          const list = async () =>
            (
              await contents.list({
                collectionId,
                locale: "ja",
                omitFieldIds: ["body", "old", "none"],
                orderBy: "createdAt",
                direction: "asc",
                limit: 1,
                offset: 0,
              })
            ).contents[0];

          await contents.update(id, "ja", contentChanges({ draft: data }), 1);
          expect(await list()).toMatchObject({ draft: kept, published: null });
          expect((await list())?.draft).toEqual(kept);

          await contents.update(
            id,
            "ja",
            contentChanges({
              draft: null,
              published: data,
              publishedAt: T2,
              revisedAt: T2,
            }),
            2,
          );
          expect(await list()).toMatchObject({ draft: null });
          expect((await list())?.published).toEqual(kept);
        });

        // D1 の上限（1 つの文のパラメータは 100 個、関数の引数は 127 個）を超えても失敗しない
        it("省く項目が多くても、すべて省く", async () => {
          const { contents } = opened.repositories;
          const { collectionId, id } = newContent(1);
          const omitFieldIds = Array.from({ length: 2000 }, (_, i) => `f${i}`);
          const long = Object.fromEntries(
            omitFieldIds.map((key) => [key, "x"]),
          );
          await contents.update(
            id,
            "ja",
            contentChanges({ draft: { ...long, title: "題名" } }),
            1,
          );

          const page = await contents.list({
            collectionId,
            locale: "ja",
            omitFieldIds,
            orderBy: "createdAt",
            direction: "asc",
            limit: 1,
            offset: 0,
          });

          expect(page.contents[0]?.draft).toEqual({ title: "題名" });
        });

        it("作成日時の昇順・降順に並べる", async () => {
          expect((await listContents()).slugs).toEqual([
            "post-1",
            "post-2",
            "post-3",
          ]);
          expect((await listContents({ direction: "desc" })).slugs).toEqual([
            "post-3",
            "post-2",
            "post-1",
          ]);
        });

        it("ページに分けても、総件数は全体の数を返す", async () => {
          expect(await listContents({ limit: 2, offset: 2 })).toEqual({
            slugs: ["post-3"],
            totalCount: 3,
          });
          expect(await listContents({ limit: 2, offset: 4 })).toEqual({
            slugs: [],
            totalCount: 3,
          });
        });

        it("中身のないロケールでは空になる", async () => {
          expect(await listContents({ locale: "en" })).toEqual({
            slugs: [],
            totalCount: 0,
          });
        });

        it.each(["updatedAt", "publishedAt", "revisedAt"] as const)(
          "%s で並べ、同じ日時（公開していないものどうし）は ID の順にする",
          async (orderBy) => {
            await publish(1, T3);
            const slugs = (await listContents({ orderBy, direction: "desc" }))
              .slugs;
            expect(slugs).toEqual(["post-1", "post-3", "post-2"]);
          },
        );

        it("状態で絞り込み、総件数も絞り込んだ数になる", async () => {
          await publish(1, T3);
          await publish(2, T3, true);

          // 公開中での絞り込みは、サイトに出ているものすべて（下書きがあるものも）を返す
          expect(await listContents({ status: "published" })).toEqual({
            slugs: ["post-1", "post-2"],
            totalCount: 2,
          });
          expect(
            await listContents({ status: "published_with_draft" }),
          ).toEqual({
            slugs: ["post-2"],
            totalCount: 1,
          });
          expect(await listContents({ status: "draft" })).toEqual({
            slugs: ["post-3"],
            totalCount: 1,
          });
        });
      });

      describe("保存・公開・非公開（update）", () => {
        const { id, collectionId } = newContent();
        const usedMedia = () =>
          opened.query(
            `SELECT DISTINCT media_id FROM media_usages WHERE content_id = '${id}' ORDER BY media_id`,
          );

        it("大きさの上限の中身を、下書きと公開中の両方に入れられる", async () => {
          const { contents } = opened.repositories;
          const wrapperBytes = JSON.stringify({ title: "" }).length;
          const largest = {
            title: "a".repeat(maxContentDataBytes - wrapperBytes),
          };
          await contents.insert(newContent(1, { draft: largest }));

          const changes = contentChanges({
            draft: largest,
            published: largest,
            publishedAt: T2,
            revisedAt: T2,
          });
          expect(await contents.update(id, "ja", changes, 1)).toMatchObject({
            ok: true,
          });

          const found = await contents.findById(collectionId, id, "ja");
          expect(found?.draft?.title).toHaveLength(largest.title.length);
          expect(found?.published?.title).toHaveLength(largest.title.length);
        });

        it("中身・日時・更新者を書き換え、版を 1 つ進める。ほかのコンテンツと、作成日時・作成者・スラッグは変わらない", async () => {
          const { contents, editors } = opened.repositories;
          const other = editor({
            id: "0194a000-0000-7000-8000-000000000002",
            authId: "auth-2",
          });
          await editors.insertIfAbsent(other);
          await contents.insert(newContent(1));
          await contents.insert(newContent(2));
          const changes = contentChanges({
            published: { title: "公開中" },
            updatedBy: other.id,
            publishedAt: T2,
            revisedAt: T3,
          });

          expect(await contents.update(id, "ja", changes, 1)).toEqual({
            ok: true,
            value: undefined,
          });

          expect(await contents.findById(collectionId, id, "ja")).toEqual({
            ...newContent(1),
            ...changes,
            version: 2,
          });
          expect(
            await contents.findById(collectionId, newContent(2).id, "ja"),
          ).toMatchObject({ draft: newContent(2).draft, version: 1 });
        });

        it("null にした中身は、なくなる", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent());
          await publish(1, T2);
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { draft: null, published: newContent().draft },
          );

          await contents.update(id, "ja", contentChanges(), 2);
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { draft: { title: "直した記事" }, published: null },
          );
        });

        it("下書きと公開中の両方の画像を使用箇所にし、使わなくなった画像は外す", async () => {
          const { contents } = opened.repositories;
          await addMedia(1, 2, 3);
          await contents.insert(newContent(1, { draft: cover(1) }));
          await contents.insert(newContent(2, { draft: cover(1) }));

          await contents.update(
            id,
            "ja",
            contentChanges({
              draft: cover(2),
              // 画像 2 は下書きと別のフィールドで、画像 3 は公開中の中身だけが使う
              published: { ...cover(3), icon: cover(2).cover },
              publishedAt: T2,
              revisedAt: T2,
            }),
            1,
          );

          expect(await usedMedia()).toEqual([
            { media_id: mediaId(2) },
            { media_id: mediaId(3) },
          ]);
          // ほかのコンテンツの使用箇所は変わらない
          expect(await usages()).toContainEqual({
            content_id: newContent(2).id,
            field_id: "cover",
            media_id: mediaId(1),
          });
        });

        it("下書きと公開中の同じフィールドで同じ画像を使っていても、保存できて 1 組になる", async () => {
          const { contents } = opened.repositories;
          await addMedia(1);
          await contents.insert(newContent(1, { draft: cover(1) }));

          const changes = contentChanges({
            draft: cover(1),
            published: cover(1),
            publishedAt: T2,
            revisedAt: T2,
          });
          expect(await contents.update(id, "ja", changes, 1)).toMatchObject({
            ok: true,
          });
          expect(await usages()).toHaveLength(1);
        });

        it("ほかのロケールが使っている画像は、使用箇所に残る", async () => {
          const { contents } = opened.repositories;
          await addMedia(1, 2);
          await contents.insert(newContent(1, { draft: cover(1) }));
          await opened.query(
            `INSERT INTO content_locales (content_id, locale, draft_data, updated_at, updated_by) SELECT content_id, 'en', draft_data, updated_at, updated_by FROM content_locales WHERE content_id = '${id}'`,
          );

          await contents.update(
            id,
            "ja",
            contentChanges({ draft: cover(2) }),
            1,
          );

          expect(await usedMedia()).toEqual([
            { media_id: mediaId(1) },
            { media_id: mediaId(2) },
          ]);
          expect(await contents.findById(collectionId, id, "en")).toMatchObject(
            { draft: cover(1), version: 1 },
          );
        });

        it("読んだあとでほかの人が先に更新していれば version_conflict を返し、中身も使用箇所も変えない", async () => {
          const { contents } = opened.repositories;
          await addMedia(1, 2);
          await contents.insert(newContent());
          await contents.update(
            id,
            "ja",
            contentChanges({ draft: cover(1) }),
            1,
          );

          expect(
            await contents.update(
              id,
              "ja",
              contentChanges({ draft: cover(2) }),
              1,
            ),
          ).toEqual({ ok: false, error: { code: "version_conflict" } });
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { draft: cover(1), version: 2 },
          );
          expect(await usedMedia()).toEqual([{ media_id: mediaId(1) }]);
        });

        it("メディア一覧にない画像があれば、その ID と media_not_found を返し、中身も使用箇所も変えない", async () => {
          const { contents } = opened.repositories;
          await addMedia(1);
          await contents.insert(newContent(1, { draft: cover(1) }));

          expect(
            await contents.update(
              id,
              "ja",
              contentChanges({
                draft: cover(2),
                published: cover(3),
                publishedAt: T2,
                revisedAt: T2,
              }),
              1,
            ),
          ).toEqual({
            ok: false,
            error: {
              code: "media_not_found",
              details: { mediaIds: [mediaId(2), mediaId(3)] },
            },
          });
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { draft: cover(1), version: 1 },
          );
          expect(await usedMedia()).toEqual([{ media_id: mediaId(1) }]);
        });

        // 下書きと公開中を合わせると 100 個を超えうるので、ない画像を調べる文も D1 のパラメータの上限で分ける
        it("画像が 100 枚を超えていても、メディア一覧にない画像を見つける", async () => {
          const { contents } = opened.repositories;
          const numbers = Array.from({ length: 100 }, (_, index) => index + 1);
          await addMedia(...numbers);
          await setFields(numbers.map((n) => imageField(`f${n}`)));
          await contents.insert(newContent());

          const result = await contents.update(
            id,
            "ja",
            contentChanges({
              draft: Object.fromEntries(
                numbers.map((n) => [`f${n}`, cover(n).cover]),
              ),
              published: { f1: cover(101).cover },
              publishedAt: T2,
              revisedAt: T2,
            }),
            1,
          );

          expect(result).toEqual({
            ok: false,
            error: {
              code: "media_not_found",
              details: { mediaIds: [mediaId(101)] },
            },
          });
        });

        it("消したフィールドの画像が削除されたあとも保存でき、ない画像として返すのは今あるフィールドの分だけ", async () => {
          const { contents, media } = opened.repositories;
          await addMedia(1);
          await contents.insert(newContent(1, { draft: cover(1) }));
          await setFields([titleField, imageField("icon")], ["cover"]);
          expect(await media.delete(mediaId(1))).toMatchObject({ ok: true });
          // 公開中の中身には、消したフィールドの値が残っていることがある
          const stale = { published: cover(1), publishedAt: T2, revisedAt: T2 };

          expect(
            await contents.update(id, "ja", contentChanges(stale), 1),
          ).toMatchObject({ ok: true });
          expect(await usages()).toEqual([]);
          expect(
            await contents.update(
              id,
              "ja",
              contentChanges({ ...stale, draft: { icon: cover(2).cover } }),
              2,
            ),
          ).toEqual({
            ok: false,
            error: {
              code: "media_not_found",
              details: { mediaIds: [mediaId(2)] },
            },
          });
        });

        it("いない編集者で保存しようとしたときは、版の食い違いなどにせず例外にし、何も変えない", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent());

          expect(
            await rejection(
              contents.update(
                id,
                "ja",
                contentChanges({ updatedBy: "nobody" }),
                1,
              ),
            ),
          ).toMatch(/FOREIGN KEY constraint failed/);
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { draft: newContent().draft, version: 1 },
          );
        });

        it("保存の失敗をログに残す形にすると、原因は残り、下書きの中身は残らない", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent());
          const error: unknown = await contents
            .update(
              id,
              "ja",
              contentChanges({
                draft: { title: "secret-title" },
                updatedBy: "nobody",
              }),
              1,
            )
            .catch((failure: unknown) => failure);

          const log = JSON.stringify(toErrorLog(error));

          expect(log).toMatch(/FOREIGN KEY constraint failed/);
          expect(log).not.toContain("secret");
        });

        it("消されたコンテンツや、中身のないロケールなら not_found を返す", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent());
          const notFound = { ok: false, error: { code: "not_found" } };

          expect(await contents.update(id, "en", contentChanges(), 1)).toEqual(
            notFound,
          );
          await contents.delete(id);
          expect(await contents.update(id, "ja", contentChanges(), 1)).toEqual(
            notFound,
          );
        });
      });

      describe("スラッグの変更（updateSlug）", () => {
        const { id, collectionId } = newContent(1);

        it("スラッグだけを変え、すぐ公開 API に反映する。古いスラッグでは引けず、ほかのコンテンツが使える", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent(1));
          await contents.insert(newContent(2));
          await publish(1, T2);
          const before = await contents.findById(collectionId, id, "ja");

          expect(await contents.updateSlug(id, "renamed")).toEqual({
            ok: true,
            value: undefined,
          });

          expect(await contents.findById(collectionId, id, "ja")).toEqual({
            ...before,
            slug: "renamed",
          });
          expect(await findPublished("renamed")).toMatchObject({ id });
          expect(await findPublished("post-1")).toBeNull();
          expect(
            await contents.updateSlug(newContent(2).id, "post-1"),
          ).toMatchObject({ ok: true });
        });

        it("同じコレクションのほかのコンテンツが使っていれば slug_taken を返す。ほかのコレクションのものとは重なってよい", async () => {
          const { contents } = opened.repositories;
          await contents.insert(newContent(1));
          await contents.insert(newContent(2));
          await contents.insert(
            newContent(3, { collectionId: otherCollection().id }),
          );

          expect(await contents.updateSlug(id, "post-2")).toEqual({
            ok: false,
            error: { code: "slug_taken" },
          });
          expect(await contents.findById(collectionId, id, "ja")).toMatchObject(
            { slug: "post-1" },
          );
          expect(await contents.updateSlug(id, "post-3")).toMatchObject({
            ok: true,
          });
        });

        it("消されていれば not_found を返す", async () => {
          expect(
            await opened.repositories.contents.updateSlug(id, "renamed"),
          ).toEqual({ ok: false, error: { code: "not_found" } });
        });
      });

      it("消すと中身と使用箇所も消え、メディアとほかのコンテンツは残る。ないものを消しても失敗しない", async () => {
        const { contents } = opened.repositories;
        await addMedia(1);
        const { id, collectionId } = newContent(1);
        await contents.insert(
          newContent(1, {
            draft: { cover: { mediaId: mediaId(1), alt: "" } },
          }),
        );
        await contents.insert(newContent(2));

        await contents.delete(id);
        await contents.delete(id);

        expect(await contents.findById(collectionId, id, "ja")).toBeNull();
        expect(await usages()).toEqual([]);
        expect(
          await opened.query("SELECT content_id FROM content_locales"),
        ).toEqual([{ content_id: newContent(2).id }]);
        expect(await opened.query("SELECT id FROM media")).toHaveLength(1);
      });
    });

    describe("media", () => {
      beforeEach(async () => {
        await opened.repositories.editors.insertIfAbsent(editor());
      });

      it("入れたものを ID で引ける。なければ null", async () => {
        const { media } = opened.repositories;
        await media.insert(mediaItem(1));

        expect(await media.findById(mediaId(1))).toEqual(mediaItem(1));
        expect(await media.findById(mediaId(2))).toBeNull();
      });

      it("一覧は新しい順（同じ日時なら ID の逆順）で、総件数はページによらない", async () => {
        const { media } = opened.repositories;
        await media.insert(mediaItem(3));
        await media.insert(mediaItem(1, T2));
        await media.insert(mediaItem(2));

        expect(await media.list({ limit: 2, offset: 0 })).toEqual({
          media: [mediaItem(1, T2), mediaItem(3)],
          totalCount: 3,
        });
        expect(await media.list({ limit: 2, offset: 2 })).toEqual({
          media: [mediaItem(2)],
          totalCount: 3,
        });
      });

      it("使われていなければ消し、消したものを返す。もう一度消すと not_found", async () => {
        const { media } = opened.repositories;
        await media.insert(mediaItem(1));
        await media.insert(mediaItem(2));

        expect(await media.delete(mediaId(1))).toEqual({
          ok: true,
          value: mediaItem(1),
        });
        expect(await media.delete(mediaId(1))).toEqual({
          ok: false,
          error: { code: "not_found" },
        });
        expect((await media.list({ limit: 10, offset: 0 })).media).toEqual([
          mediaItem(2),
        ]);
      });

      it("フィールドを消すと、その画像だけが使われていない扱いになる。記事の中身と、ほかのフィールド・コレクションの使用箇所は変わらない", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());
        for (const n of [1, 2, 3]) {
          await media.insert(mediaItem(n));
        }
        const draft = { ...cover(1), icon: cover(2).cover };
        await contents.insert(newContent(1, { draft }));
        await contents.insert(
          newContent(2, {
            collectionId: otherCollection().id,
            draft: cover(3),
          }),
        );

        expect(
          await setFields([titleField, imageField("icon")], ["cover"]),
        ).toMatchObject({ ok: true, value: { version: 2 } });

        expect(await usages()).toEqual([
          {
            content_id: newContent(1).id,
            field_id: "icon",
            media_id: mediaId(2),
          },
          {
            content_id: newContent(2).id,
            field_id: "cover",
            media_id: mediaId(3),
          },
        ]);
        expect(
          await contents.findById(collection().id, newContent(1).id, "ja"),
        ).toMatchObject({ draft, version: 1 });
        expect(await media.delete(mediaId(1))).toMatchObject({ ok: true });
        expect(await media.delete(mediaId(2))).toMatchObject({
          error: { code: "media_in_use" },
        });
      });

      it("前から残っている、今の定義にないフィールドの使用箇所も、フィールドを消すときに消す", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await media.insert(mediaItem(1));
        await contents.insert(newContent(1));
        await opened.query(
          `INSERT INTO media_usages (content_id, field_id, media_id) VALUES ('${newContent(1).id}', 'old', '${mediaId(1)}')`,
        );

        await setFields([titleField, imageField("cover")], ["icon"]);

        expect(await usages()).toEqual([]);
      });

      it("フィールドを消す更新が版の食い違いで失敗したら、使用箇所も変えない", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await media.insert(mediaItem(1));
        await contents.insert(newContent(1, { draft: cover(1) }));
        await setFields([...collection().fields]);

        expect(await setFields([titleField], ["cover", "icon"], 1)).toEqual({
          ok: false,
          error: { code: "version_conflict" },
        });
        expect(await media.listUsages(mediaId(1))).toMatchObject({
          usageCount: 1,
        });
      });

      it("1 件の記事が複数のフィールドで使っていても、1 件と数える", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await media.insert(mediaItem(1));
        await contents.insert(
          newContent(1, { draft: { ...cover(1), icon: cover(1).cover } }),
        );

        expect(await usages()).toHaveLength(2);
        const listed = await media.listUsages(mediaId(1));
        expect(listed.usages).toHaveLength(1);
        expect(listed.usageCount).toBe(1);
      });

      it("使用箇所は 100 件までを返し、総件数は全部を数える", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await media.insert(mediaItem(1));
        for (let n = 1; n <= 101; n++) {
          // oxlint-disable-next-line no-await-in-loop -- 1 つの接続に順に書く
          await contents.insert(newContent(n, { draft: cover(1) }));
        }

        const listed = await media.listUsages(mediaId(1));

        expect(listed.usages).toHaveLength(100);
        expect(listed.usageCount).toBe(101);
      });

      it("下書きや公開中の中身で使われていれば消さずに、使用箇所を返す", async () => {
        const { collections, contents, media } = opened.repositories;
        await collections.insert(collection());
        await collections.insert(otherCollection());
        await media.insert(mediaItem(1));
        await media.insert(mediaItem(2));
        await contents.insert(newContent(1, { draft: cover(1) }));
        await contents.insert(
          newContent(2, {
            collectionId: otherCollection().id,
            slug: null,
            draft: cover(1),
          }),
        );
        await contents.insert(newContent(3, { draft: cover(2) }));
        // 1 は公開中の中身だけ、2 は下書きだけで使っている
        await contents.update(
          newContent(1).id,
          "ja",
          contentChanges({
            draft: null,
            published: cover(1),
            publishedAt: T2,
            revisedAt: T2,
          }),
          1,
        );
        const expected = [
          {
            contentId: newContent(1).id,
            slug: "post-1",
            collection: { name: "blogs", label: "ブログ" },
          },
          {
            contentId: newContent(2).id,
            slug: null,
            collection: { name: "news", label: "お知らせ" },
          },
        ];

        expect(await media.listUsages(mediaId(1))).toEqual({
          usages: expected,
          usageCount: 2,
        });
        expect(await media.delete(mediaId(1))).toEqual({
          ok: false,
          error: {
            code: "media_in_use",
            details: { usages: expected, usageCount: 2 },
          },
        });
        expect(await media.findById(mediaId(1))).toEqual(mediaItem(1));

        // 使っていたコンテンツを消せば、使われていない扱いになる（ADR 0011）
        await contents.delete(newContent(1).id);
        await contents.delete(newContent(2).id);
        expect(await media.listUsages(mediaId(1))).toEqual({
          usages: [],
          usageCount: 0,
        });
        expect(await media.delete(mediaId(1))).toMatchObject({ ok: true });
      });
    });

    describe("apiKeys", () => {
      it("入れたものを、新しい順（同じ日時なら ID の逆順）に返す", async () => {
        const { apiKeys } = opened.repositories;
        await apiKeys.insert(apiKey(3), keyHash(3));
        await apiKeys.insert(apiKey(1, T2), keyHash(1));
        await apiKeys.insert(apiKey(2), keyHash(2));

        expect(await apiKeys.list()).toEqual([
          apiKey(1, T2),
          apiKey(3),
          apiKey(2),
        ]);
      });

      it("失効させると公開 API で使えなくなり、2 回目は最初の日時のまま成功する", async () => {
        const { apiKeys } = opened.repositories;
        const { apiKeys: publicApiKeys } = opened.publicRepositories;
        await apiKeys.insert(apiKey(1), keyHash(1));
        await apiKeys.insert(apiKey(2), keyHash(2));
        expect(await publicApiKeys.isActive(keyHash(1))).toBe(true);

        expect(await apiKeys.revoke(apiKey(1).id, T2)).toEqual({ ok: true });
        expect(await apiKeys.revoke(apiKey(1).id, T3)).toEqual({ ok: true });

        expect(await apiKeys.list()).toEqual([
          apiKey(2),
          { ...apiKey(1), revokedAt: T2 },
        ]);
        expect(await publicApiKeys.isActive(keyHash(1))).toBe(false);
        expect(await publicApiKeys.isActive(keyHash(2))).toBe(true);
      });

      it("失効の時刻が発行より前（時計のずれ）でも、発行日時で失効できる", async () => {
        const { apiKeys } = opened.repositories;
        await apiKeys.insert(apiKey(1, T2), keyHash(1));

        await apiKeys.revoke(apiKey(1).id, T1);

        expect(await apiKeys.list()).toEqual([
          { ...apiKey(1, T2), revokedAt: T2 },
        ]);
      });

      it("ないキーの失効は not_found を返す", async () => {
        expect(
          await opened.repositories.apiKeys.revoke(apiKey(1).id, T2),
        ).toEqual({ ok: false, error: { code: "not_found" } });
      });
    });

    describe("公開用の contents", () => {
      beforeEach(async () => {
        const { editors, collections, contents } = opened.repositories;
        await editors.insertIfAbsent(editor());
        await collections.insert(collection());
        await collections.insert(otherCollection());
        await addMedia(1, 2, 3);
        await contents.insert(newContent(1, { draft: cover(1) }));
      });

      it("公開中の中身と日時を、画像の情報と一緒に返す。下書きは含めない", async () => {
        await opened.repositories.contents.update(
          newContent(1).id,
          "ja",
          contentChanges({
            draft: { title: "書きかけ" },
            published: cover(2),
            updatedAt: T3,
            publishedAt: T1,
            revisedAt: T2,
          }),
          1,
        );

        expect(await findPublished()).toEqual({
          id: newContent(1).id,
          slug: "post-1",
          createdAt: newContent(1).createdAt,
          updatedAt: T3,
          publishedAt: T1,
          revisedAt: T2,
          data: cover(2),
          images: new Map([
            [mediaId(2), { key: "k2.webp", width: 1, height: 1 }],
          ]),
        });
      });

      // フィールドの定義を読んでから記事を読むまでの間に、フィールドが消されたときのため（ADR 0026）
      it("フィールドが消されて使用箇所がなくなっても、中身にある画像の情報を返す", async () => {
        await opened.repositories.contents.update(
          newContent(1).id,
          "ja",
          contentChanges({
            published: cover(2),
            publishedAt: T1,
            revisedAt: T1,
          }),
          1,
        );
        await setFields([titleField, imageField("icon")], ["cover"]);

        expect(await usages()).toEqual([]);
        expect((await findPublished())?.images.has(mediaId(2))).toBe(true);
      });

      it("公開していないもの・ほかのコレクション・中身のないロケール・ないスラッグは null", async () => {
        expect(await findPublished()).toBeNull();

        await publish(1, T2);

        expect(await findPublished()).not.toBeNull();
        expect(await findPublished("post-1", "en")).toBeNull();
        expect(
          await findPublished("post-1", "ja", otherCollection().id),
        ).toBeNull();
        expect(await findPublished("post-2")).toBeNull();
        expect(await findPublished(null)).toBeNull();
      });

      it("スラッグに null を渡すと、オブジェクト形式の 1 件を返す", async () => {
        const about = { collectionId: otherCollection().id, slug: null };
        await opened.repositories.contents.insert(newContent(2, about));
        await publish(2, T2);

        const found = await findPublished(null, "ja", about.collectionId);

        expect(found).toMatchObject({ id: newContent(2).id, slug: null });
      });

      it("一覧は公開中のものだけを数え、そのページの記事が使う画像を一緒に返す", async () => {
        const { contents } = opened.repositories;
        await contents.insert(newContent(2, { draft: cover(2) }));
        await contents.insert(newContent(3, { draft: cover(3) }));
        await contents.insert(newContent(4));
        await contents.insert(
          newContent(5, { collectionId: otherCollection().id }),
        );
        // 1 と 2 は公開日時が同じなので、ID の順になる
        for (const n of [1, 2]) {
          await contents.update(
            newContent(n).id,
            "ja",
            contentChanges({
              draft: null,
              published: cover(n),
              publishedAt: T1,
              revisedAt: T1,
            }),
            1,
          );
        }
        await contents.update(
          newContent(3).id,
          "ja",
          contentChanges({
            draft: null,
            published: cover(3),
            publishedAt: T2,
            revisedAt: T2,
          }),
          1,
        );
        await publish(5, T3);
        const list = async (
          direction: "asc" | "desc",
          offset: number,
          locale = "ja",
        ) => {
          const page = await opened.publicRepositories.contents.listPublished({
            collectionId: collection().id,
            locale,
            orderBy: "publishedAt",
            direction,
            limit: 2,
            offset,
          });
          return {
            slugs: page.contents.map(({ slug }) => slug),
            images: new Set(page.contents[0]?.images.keys()),
            totalCount: page.totalCount,
          };
        };

        expect(await list("asc", 0)).toEqual({
          slugs: ["post-1", "post-2"],
          images: new Set([mediaId(1), mediaId(2)]),
          totalCount: 3,
        });
        expect(await list("asc", 2)).toEqual({
          slugs: ["post-3"],
          images: new Set([mediaId(3)]),
          totalCount: 3,
        });
        expect(await list("desc", 0)).toMatchObject({
          slugs: ["post-3", "post-2"],
        });
        expect(await list("asc", 0, "en")).toMatchObject({ totalCount: 0 });
      });
    });

    describe("公開用の apiKeys", () => {
      const activeHash = "a".repeat(64);
      const revokedHash = "b".repeat(64);

      beforeEach(async () => {
        await opened.query(
          `INSERT INTO api_keys (id, name, key_hash, key_prefix, created_at, revoked_at) VALUES ('k1', '有効', '${activeHash}', 'kiji_aaaa', '2026-12-24T00:00:00.000Z', NULL), ('k2', '失効', '${revokedHash}', 'kiji_bbbb', '2026-12-24T00:00:00.000Z', '2026-12-25T00:00:00.000Z')`,
        );
      });

      it.each([
        ["有効なキー", activeHash, true],
        ["失効したキー", revokedHash, false],
        ["ないキー", "c".repeat(64), false],
      ])("%s を見分ける", async (_label, hash, expected) => {
        expect(await opened.publicRepositories.apiKeys.isActive(hash)).toBe(
          expected,
        );
      });
    });

    describe.each([
      {
        key: "defaultLocale",
        method: "getDefaultLocale",
        valid: ["ja", "en-US"],
        broken: ['"en-us"', '""', '["ja"]'],
      },
      {
        key: "timeZone",
        method: "getTimeZone",
        valid: ["Asia/Tokyo", "America/New_York"],
        broken: ['"Asia/Nowhere"', '"JST"', '"+09:00"', '["Asia/Tokyo"]'],
      },
      {
        key: "maxMediaSize",
        method: "getMaxMediaSize",
        valid: [1_048_576, 52_428_800],
        broken: ["0", "1048577", "53477376", '"10485760"'],
      },
    ] as const)("settings（$key）", ({ key, method, valid, broken }) => {
      it.each<string | number>(valid)(
        "設定した値（%s）を返す",
        async (value) => {
          await setSetting(key, JSON.stringify(value));

          expect(await opened.repositories.settings[method]()).toBe(value);
        },
      );

      it("行がなければ、ほかの値で補わずに例外にする", async () => {
        await opened.query("DELETE FROM settings");

        expect(
          await rejection(opened.repositories.settings[method]()),
        ).toContain(`設定がないか、壊れています: ${key}`);
      });

      it.each(broken)("正しくない値（%s）なら例外にする", async (value) => {
        await setSetting(key, value);

        expect(
          await rejection(opened.repositories.settings[method]()),
        ).toContain(`設定がないか、壊れています: ${key}`);
      });
    });

    describe("settings の変更", () => {
      it.each([
        ["行があれば置き換える", undefined],
        ["行がなければ足す", "DELETE FROM settings WHERE key = 'maxMediaSize'"],
      ])("maxMediaSize: %s", async (_label, before) => {
        // D1 のテストでは、マイグレーションで入った行も消えている
        await setSetting("timeZone", '"Asia/Tokyo"');
        await setSetting("maxMediaSize", "10485760");
        if (before) await opened.query(before);
        const { settings } = opened.repositories;

        await settings.setMaxMediaSize(
          20_971_520,
          Temporal.Instant.from("2026-12-25T00:00:00Z"),
        );

        expect(await settings.getMaxMediaSize()).toBe(20_971_520);
        expect(
          await opened.query(
            "SELECT value, updated_at FROM settings WHERE key = 'maxMediaSize'",
          ),
        ).toEqual([
          { value: "20971520", updated_at: "2026-12-25T00:00:00.000Z" },
        ]);
        // ほかの設定は変えない
        expect(await settings.getTimeZone()).toBe("Asia/Tokyo");
      });
    });
  });
}
