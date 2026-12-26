// DB の制約（CHECK・一意・外部キー・トリガー）のテストの中身（ADR 0014・0019）。D1（workerd）と libSQL（Node）の
// 両方で同じテストを流すために、DB を開く関数を受け取る形にしてある。呼ぶ側は次の 2 つ。
// - libSQL: packages/db/src/constraints.test.ts
// - D1: packages/adapter-cloudflare/src/schema-constraints.workerd.test.ts
// 型の上では入れられない値（CHECK で弾くべき値）を入れるので、クエリビルダーではなく SQL の文字列で書く。
// ただし楽観ロックの batch は、D1 版の Drizzle が生の SQL を batch で実行できないので、クエリビルダーで書く。
import { and, eq, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import { afterEach, describe, expect, it } from "vitest";
import type { Database } from "./database";
import type * as schema from "./schema";
import { contentLocales, media as mediaTable, mediaUsages } from "./schema";
import { isVersionConflictError } from "./version-conflict";

// 楽観ロックのテストで batch を使うので、Drizzle の DB に batch を足した形にする（D1 と libSQL のどちらの Drizzle も満たす）
export type ConstraintTestDatabase = BaseSQLiteDatabase<
  "async",
  unknown,
  typeof schema
> &
  Pick<Database, "batch">;

/** 開いた DB。`close` は、使い終わったら閉じる必要がある DB（libSQL）だけが持つ */
export interface OpenedConstraintTestDatabase {
  db: ConstraintTestDatabase;
  close?: () => void;
}

/**
 * マイグレーションで作るテーブルを、外部キーの子から順に並べたもの（ON DELETE RESTRICT に当たらずに消せる順）。
 * `open` は行のない DB を返す約束なので、マイグレーションで入る行（設定の既定値など）は、呼ぶ側がこの順に消す。
 * 全テーブルを含むことは、D1 のテスト（schema-constraints.workerd.test.ts）で sqlite_master と比べて確かめる
 */
export const TABLES_IN_DELETE_ORDER = [
  "media_usages",
  "content_locales",
  "contents",
  "media",
  "api_keys",
  "settings",
  "collections",
  "editors",
] as const;

const T1 = "2026-12-24T00:00:00.000Z";
const T2 = "2026-12-25T00:00:00.000Z";
const HASH = "a".repeat(64);

// 各テストで使う行の SQL。外部キーの親（editors・collections）から順に入れる
const editor = (id = "e1", authId = "sub-1") =>
  `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('${id}', '${authId}', 'a@example.com', 'admin', '${T1}')`;
const collection = (id = "c1", collectionName = "blogs", kind = "list") =>
  `INSERT INTO collections (id, name, label, kind, fields, created_at, updated_at) VALUES ('${id}', '${collectionName}', 'ラベル', '${kind}', '[]', '${T1}', '${T1}')`;
const content = (id = "a1", slug: string | null = "first") =>
  `INSERT INTO contents (id, collection_id, slug, created_at, created_by) VALUES ('${id}', 'c1', ${slug === null ? "NULL" : `'${slug}'`}, '${T1}', 'e1')`;
const contentLocale = (locale = "ja", contentId = "a1", updatedBy = "e1") =>
  `INSERT INTO content_locales (content_id, locale, draft_data, updated_at, updated_by) VALUES ('${contentId}', '${locale}', '{}', '${T1}', '${updatedBy}')`;
const media = (id = "m1", key = "k1.webp") =>
  `INSERT INTO media (id, key, filename, content_type, size, width, height, created_at, created_by) VALUES ('${id}', '${key}', 'a.webp', 'image/webp', 100, 10, 20, '${T1}', 'e1')`;
const mediaUsage = (contentId = "a1", mediaId = "m1", fieldId = "cover") =>
  `INSERT INTO media_usages (content_id, field_id, media_id) VALUES ('${contentId}', '${fieldId}', '${mediaId}')`;
/** `values` は (key, filename, content_type, size, width, height) */
const mediaWith = (values: string) =>
  `INSERT INTO media (id, key, filename, content_type, size, width, height, created_at, created_by) VALUES ('m1', ${values}, '${T1}', 'e1')`;
/** `values` は (name, key_hash, key_prefix, created_at, revoked_at) */
const apiKey = (id: string, values: string) =>
  `INSERT INTO api_keys (id, name, key_hash, key_prefix, created_at, revoked_at) VALUES ('${id}', ${values})`;

/**
 * 失敗するはずの操作を実行し、エラーのメッセージを返す（Drizzle が包んだ元のエラーのメッセージも含める）。
 * テストでは `expect(await rejection(...)).toMatch(/CHECK constraint failed: .../)` のように、どの制約で弾かれたかまで確かめる
 */
export async function rejection(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return messagesOf(error).join("\n");
  }
  return "（エラーにならなかった）";
}

/** エラーと、その原因（`cause`）をたどったメッセージの一覧。Drizzle はドライバーのエラーを `cause` に包んで投げる */
function messagesOf(error: unknown): string[] {
  const messages: string[] = [];
  let current: unknown = error;
  while (current instanceof Error) {
    messages.push(current.message);
    current = current.cause;
  }
  return messages;
}

/** a1 の ja の中身を、読んだときの版を `readVersion` として保存し、使用箇所を m2 だけに書き直す batch */
const saveWithUsages = (db: ConstraintTestDatabase, readVersion: number) =>
  db.batch([
    // 競合する更新より前の文も取り消されることを確かめるために、先に別の行を入れる
    db.insert(mediaTable).values({
      id: "m2",
      key: "k2.webp",
      filename: "b.webp",
      contentType: "image/webp",
      size: 100,
      width: 10,
      height: 20,
      createdAt: T2,
      createdBy: "e1",
    }),
    // WHERE に「version = 読んだ版」を付けない。付けると、食い違ったときに 0 行の更新になってトリガーが動かず、
    // エラーにならないまま後ろの文が確定する
    db
      .update(contentLocales)
      .set({
        draftData: { title: "saved" },
        version: readVersion + 1,
        updatedAt: T2,
      })
      .where(
        and(
          eq(contentLocales.contentId, "a1"),
          eq(contentLocales.locale, "ja"),
        ),
      ),
    db.delete(mediaUsages).where(eq(mediaUsages.contentId, "a1")),
    db
      .insert(mediaUsages)
      .values({ contentId: "a1", fieldId: "cover", mediaId: "m2" }),
  ]);

/** a1 の ja の版・中身と、使用箇所の一覧・メディアの数 */
async function snapshotOfSave(db: ConstraintTestDatabase) {
  const locale = await db.all<{ version: number; draft_data: string }>(
    sql.raw(
      "SELECT version, draft_data FROM content_locales WHERE content_id = 'a1' AND locale = 'ja'",
    ),
  );
  const usages = await db.all<{ media_id: string }>(
    sql.raw(
      "SELECT media_id FROM media_usages WHERE content_id = 'a1' ORDER BY media_id",
    ),
  );
  const mediaCount = await db.all<{ n: number }>(
    sql.raw("SELECT count(*) AS n FROM media"),
  );
  return { locale, usages, mediaCount: mediaCount[0]?.n };
}

/**
 * 全マイグレーションを当てた DB で、制約が効くことを確かめる。
 * `open` はテストごとに呼ぶので、毎回まだ行のない DB を返す
 */
export function describeSchemaConstraints(
  name: string,
  open: () => Promise<OpenedConstraintTestDatabase>,
): void {
  describe(`DB の制約（${name}）`, () => {
    let opened: OpenedConstraintTestDatabase | undefined;

    afterEach(() => {
      opened?.close?.();
      opened = undefined;
    });

    /** DB を開き、SQL を実行する `run` と、行数を数える `count` を返す。`rows` の SQL を先に入れておく */
    async function setup(...rows: string[]) {
      opened = await open();
      const { db } = opened;
      const run = (query: string) => db.run(sql.raw(query));
      const count = async (table: string) => {
        const result = await db.all<{ n: number }>(
          sql.raw(`SELECT count(*) AS n FROM ${table}`),
        );
        return result[0]?.n;
      };
      for (const row of rows) {
        await run(row);
      }
      return { db, run, count };
    }

    /** 編集者・コレクション・記事・ロケールごとの中身が 1 つずつある DB */
    const withContent = () =>
      setup(editor(), collection(), content(), contentLocale());
    /** さらに、記事がメディアを 1 つ使っている DB */
    const withUsage = () =>
      setup(
        editor(),
        collection(),
        content(),
        contentLocale(),
        media(),
        mediaUsage(),
      );

    describe("collections", () => {
      it("正しい行は入る", async () => {
        const { run, count } = await setup();
        await run(collection("c1", "blogs", "list"));
        await run(collection("c2", "about", "object"));
        expect(await count("collections")).toBe(2);
      });

      it("kind は list と object に限る", async () => {
        const { run } = await setup();
        expect(
          await rejection(run(collection("c1", "blogs", "other"))),
        ).toMatch(/CHECK constraint failed: collections_kind_check/);
      });

      it.each([["{}"], ['"x"'], ["not json"]])(
        "fields は JSON の配列に限る（%s を弾く）",
        async (fields) => {
          const { run } = await setup();
          const query = `INSERT INTO collections (id, name, label, kind, fields, created_at, updated_at) VALUES ('c1', 'blogs', 'ラベル', 'list', '${fields}', '${T1}', '${T1}')`;
          expect(await rejection(run(query))).toMatch(
            /CHECK constraint failed: collections_fields_check/,
          );
        },
      );

      it.each([["{}"], ['"x"'], ["not json"]])(
        "retired_field_ids は JSON の配列に限る（%s を弾く）",
        async (ids) => {
          const { run } = await setup(collection("c1", "blogs"));
          const query = `UPDATE collections SET retired_field_ids = '${ids}', version = 2 WHERE id = 'c1'`;
          expect(await rejection(run(query))).toMatch(
            /CHECK constraint failed: collections_retired_field_ids_check/,
          );
        },
      );

      it("name は一意", async () => {
        const { run } = await setup(collection("c1", "blogs"));
        expect(await rejection(run(collection("c2", "blogs")))).toMatch(
          /UNIQUE constraint failed: collections\.name/,
        );
      });
    });

    describe("contents", () => {
      it("スラッグは空の文字列にならない", async () => {
        const { run } = await setup(editor(), collection());
        expect(await rejection(run(content("a1", "")))).toMatch(
          /CHECK constraint failed: contents_slug_check/,
        );
      });

      it("スラッグはコレクションの中で一意", async () => {
        const { run } = await setup(
          editor(),
          collection(),
          content("a1", "same"),
        );
        expect(await rejection(run(content("a2", "same")))).toMatch(
          /UNIQUE constraint failed: contents\.collection_id, contents\.slug/,
        );
      });

      it("スラッグのない行はコレクションごとに 1 つだけ", async () => {
        const { run } = await setup(
          editor(),
          collection(),
          content("a1", null),
        );
        expect(await rejection(run(content("a2", null)))).toMatch(
          /UNIQUE constraint failed: contents\.collection_id(?!,)/,
        );
      });

      it("collection_id はあるコレクションを指す", async () => {
        const { run } = await setup(editor());
        expect(await rejection(run(content()))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
      });

      it("コレクションを消すと、記事とロケールごとの中身も消える", async () => {
        const { run, count } = await withContent();
        await run("DELETE FROM collections WHERE id = 'c1'");
        expect(await count("contents")).toBe(0);
        expect(await count("content_locales")).toBe(0);
      });
    });

    describe("content_locales", () => {
      it("content_id と locale の組は一意", async () => {
        const { run } = await withContent();
        expect(await rejection(run(contentLocale("ja")))).toMatch(
          /UNIQUE constraint failed: content_locales\.content_id, content_locales\.locale/,
        );
      });

      it("locale は空の文字列にならない", async () => {
        const { run } = await withContent();
        expect(await rejection(run(contentLocale("")))).toMatch(
          /CHECK constraint failed: content_locales_locale_check/,
        );
      });

      it("下書きと公開中の中身のどちらかは必要", async () => {
        const { run } = await withContent();
        const query = `INSERT INTO content_locales (content_id, locale, updated_at, updated_by) VALUES ('a1', 'en', '${T1}', 'e1')`;
        expect(await rejection(run(query))).toMatch(
          /CHECK constraint failed: content_locales_data_presence_check/,
        );
      });

      it.each([["[]"], ["not json"]])(
        "draft_data は JSON のオブジェクトに限る（%s を弾く）",
        async (value) => {
          const { run } = await withContent();
          const query = `INSERT INTO content_locales (content_id, locale, draft_data, updated_at, updated_by) VALUES ('a1', 'en', '${value}', '${T1}', 'e1')`;
          expect(await rejection(run(query))).toMatch(
            /CHECK constraint failed: content_locales_draft_data_check/,
          );
        },
      );

      it.each([['"x"'], ["[]"], ["not json"]])(
        "published_data は JSON のオブジェクトに限る（%s を弾く）",
        async (value) => {
          const { run } = await withContent();
          const query = `INSERT INTO content_locales (content_id, locale, published_data, updated_at, updated_by, published_at, revised_at) VALUES ('a1', 'en', '${value}', '${T1}', 'e1', '${T1}', '${T1}')`;
          expect(await rejection(run(query))).toMatch(
            /CHECK constraint failed: content_locales_published_data_check/,
          );
        },
      );

      it.each([
        ["どちらもない", "NULL, NULL"],
        ["公開日時だけある", `'${T1}', NULL`],
        ["改訂日時だけある", `NULL, '${T1}'`],
      ])(
        "公開中なら公開日時と改訂日時がある（%s 行を弾く）",
        async (_, dates) => {
          const { run } = await withContent();
          const query = `INSERT INTO content_locales (content_id, locale, published_data, updated_at, updated_by, published_at, revised_at) VALUES ('a1', 'en', '{}', '${T1}', 'e1', ${dates})`;
          expect(await rejection(run(query))).toMatch(
            /CHECK constraint failed: content_locales_published_dates_check/,
          );
        },
      );

      it("content_id はある記事を指し、記事を消すと消える", async () => {
        const { run, count } = await withContent();
        expect(await rejection(run(contentLocale("ja", "zz")))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
        await run("DELETE FROM contents WHERE id = 'a1'");
        expect(await count("content_locales")).toBe(0);
      });
    });

    describe("楽観ロックのトリガー", () => {
      it("content_locales は版を 1 つ進めた更新だけを通す", async () => {
        const { run } = await withContent();
        const update = (set: string) =>
          run(
            `UPDATE content_locales SET ${set} WHERE content_id = 'a1' AND locale = 'ja'`,
          );
        await update(`draft_data = '{"t":1}', version = 2`);
        // 版が古い（ほかの保存で 2 に進んだあとに、1 を読んだ人が 2 を書く）
        expect(await rejection(update("version = 2"))).toMatch(
          /version_conflict/,
        );
        // 版を進め忘れた
        expect(await rejection(update(`draft_data = '{"t":2}'`))).toMatch(
          /version_conflict/,
        );
        // 2 つ進めた
        expect(await rejection(update("version = 4"))).toMatch(
          /version_conflict/,
        );
      });

      it("collections は版を 1 つ進めた更新だけを通す", async () => {
        const { run } = await setup(collection());
        const update = (set: string) =>
          run(`UPDATE collections SET ${set} WHERE id = 'c1'`);
        await update("label = 'ブログ', version = 2");
        expect(await rejection(update("version = 2"))).toMatch(
          /version_conflict/,
        );
        expect(await rejection(update("label = 'x'"))).toMatch(
          /version_conflict/,
        );
        expect(await rejection(update("version = 4"))).toMatch(
          /version_conflict/,
        );
      });
    });

    // 記事の保存は、content_locales の更新とメディアの使用箇所の書き直しを 1 回の batch で行う（ADR 0013・0014）。
    // 版が食い違ったら、トリガーのエラーで batch 全体が取り消され、何も変わらないことを確かめる。
    // batch にはクエリビルダーで作った文を渡す（D1 版の Drizzle は生の SQL を batch で実行できないため。database.ts）
    describe("楽観ロックに失敗した batch", () => {
      it("読んだ版が今の版と同じなら、すべての文が確定する", async () => {
        const { db } = await withUsage();

        await saveWithUsages(db, 1);

        expect(await snapshotOfSave(db)).toEqual({
          locale: [{ version: 2, draft_data: '{"title":"saved"}' }],
          usages: [{ media_id: "m2" }],
          mediaCount: 2,
        });
      });

      it("読んだ版が古ければ、前の文も後ろの文も取り消され、何も変わらない", async () => {
        const { db, run } = await withUsage();
        // ほかの保存で版が 2 に進んだ
        await run(
          "UPDATE content_locales SET draft_data = '{\"title\":\"other\"}', version = 2 WHERE content_id = 'a1' AND locale = 'ja'",
        );
        const before = await snapshotOfSave(db);

        // 版 1 を読んだ人が保存する
        expect(await rejection(saveWithUsages(db, 1))).toMatch(
          /version_conflict/,
        );

        expect(await snapshotOfSave(db)).toEqual(before);
        expect(before).toEqual({
          locale: [{ version: 2, draft_data: '{"title":"other"}' }],
          usages: [{ media_id: "m1" }],
          mediaCount: 1,
        });
      });

      // リポジトリはこの関数でエラーを「競合」の戻り値に変える。D1 と libSQL でエラーの包み方やメッセージが違いうるので、
      // 実際のエラーで見分けられることを両方で固定する
      it("isVersionConflictError で、版の食い違いとほかの制約のエラーを見分けられる", async () => {
        const { db, run } = await withUsage();
        await run(
          "UPDATE content_locales SET version = 2 WHERE content_id = 'a1' AND locale = 'ja'",
        );

        const conflict = await saveWithUsages(db, 1).catch(
          (error: unknown) => error,
        );
        expect(isVersionConflictError(conflict)).toBe(true);

        // 版は合っているが、使用箇所の組の一意に当たる batch
        const duplicate = await db
          .batch([
            db
              .insert(mediaUsages)
              .values({ contentId: "a1", fieldId: "cover", mediaId: "m1" }),
          ])
          .catch((error: unknown) => error);
        expect(messagesOf(duplicate).join("\n")).toMatch(
          /UNIQUE constraint failed/,
        );
        expect(isVersionConflictError(duplicate)).toBe(false);
      });
    });

    describe("settings", () => {
      it("既定値の形の行は入る", async () => {
        const { run, count } = await setup();
        await run(
          `INSERT INTO settings (key, value, updated_at) VALUES ('locales', '["ja"]', '${T1}'), ('defaultLocale', '"ja"', '${T1}'), ('timeZone', '"Asia/Tokyo"', '${T1}')`,
        );
        expect(await count("settings")).toBe(3);
      });

      it.each([
        [
          "キーの重複",
          "('k', '1', 'x'), ('k', '2', 'x')",
          /UNIQUE constraint failed: settings\.key/,
        ],
        [
          "空のキー",
          "('', '1', 'x')",
          /CHECK constraint failed: settings_key_check/,
        ],
        [
          "JSON でない値",
          "('k', 'Asia/Tokyo', 'x')",
          /CHECK constraint failed: settings_value_check/,
        ],
        [
          "JSON の null",
          "('k', 'null', 'x')",
          /CHECK constraint failed: settings_value_check/,
        ],
      ])("%s を弾く", async (_, values, pattern) => {
        const { run } = await setup();
        const query = `INSERT INTO settings (key, value, updated_at) VALUES ${values}`;
        expect(await rejection(run(query))).toMatch(pattern);
      });
    });

    describe("media", () => {
      it("key は一意", async () => {
        const { run } = await setup(editor(), media("m1", "same"));
        expect(await rejection(run(media("m2", "same")))).toMatch(
          /UNIQUE constraint failed: media\.key/,
        );
      });

      it.each([
        ["空の key", "'', 'a', 'image/png', 1, 1, 1", "media_key_check"],
        [
          "空のファイル名",
          "'k', '', 'image/png', 1, 1, 1",
          "media_filename_check",
        ],
        ["空の種類", "'k', 'a', '', 1, 1, 1", "media_content_type_check"],
        ["サイズが 0", "'k', 'a', 'image/png', 0, 1, 1", "media_size_check"],
        [
          "サイズが文字列",
          "'k', 'a', 'image/png', 'abc', 1, 1",
          "media_size_check",
        ],
        [
          "サイズが小数",
          "'k', 'a', 'image/png', 1.5, 1, 1",
          "media_size_check",
        ],
        ["幅が 0", "'k', 'a', 'image/png', 1, 0, 1", "media_dimensions_check"],
        [
          "幅が文字列",
          "'k', 'a', 'image/png', 1, 'abc', 1",
          "media_dimensions_check",
        ],
        [
          "幅が小数",
          "'k', 'a', 'image/png', 1, 1.5, 1",
          "media_dimensions_check",
        ],
        [
          "高さが 0",
          "'k', 'a', 'image/png', 1, 1, 0",
          "media_dimensions_check",
        ],
        [
          "高さが文字列",
          "'k', 'a', 'image/png', 1, 1, 'abc'",
          "media_dimensions_check",
        ],
        [
          "高さが小数",
          "'k', 'a', 'image/png', 1, 1, 2.5",
          "media_dimensions_check",
        ],
      ])("%s を弾く", async (_, values, check) => {
        const { run } = await setup(editor());
        expect(await rejection(run(mediaWith(values)))).toMatch(
          new RegExp(`CHECK constraint failed: ${check}`),
        );
      });
    });

    describe("media_usages", () => {
      it("組は一意", async () => {
        const { run, count } = await withUsage();
        expect(await rejection(run(mediaUsage("a1", "m1")))).toMatch(
          /UNIQUE constraint failed: media_usages\.content_id, media_usages\.field_id, media_usages\.media_id/,
        );
        // 同じ記事と画像でも、フィールドが違えば別の組になる（ADR 0026）
        await run(mediaUsage("a1", "m1", "icon"));
        expect(await count("media_usages")).toBe(2);
      });

      it("フィールドの ID は空にできない", async () => {
        const { run } = await withUsage();
        expect(await rejection(run(mediaUsage("a1", "m1", "")))).toMatch(
          /CHECK constraint failed: media_usages_field_id_check/,
        );
      });

      it("ない記事やメディアは指せない", async () => {
        const { run } = await withUsage();
        expect(await rejection(run(mediaUsage("zz", "m1")))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
        expect(await rejection(run(mediaUsage("a1", "zz")))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
      });

      it("使われているメディアは消せず、記事を消すと組が消えて消せるようになる", async () => {
        const { run, count } = await withUsage();
        expect(
          await rejection(run("DELETE FROM media WHERE id = 'm1'")),
        ).toMatch(/FOREIGN KEY constraint failed/);
        await run("DELETE FROM contents WHERE id = 'a1'");
        expect(await count("media_usages")).toBe(0);
        await run("DELETE FROM media WHERE id = 'm1'");
        expect(await count("media")).toBe(0);
      });

      it("コレクションを消すと、記事を通して組も消える", async () => {
        const { run, count } = await withUsage();
        await run("DELETE FROM collections WHERE id = 'c1'");
        expect(await count("media_usages")).toBe(0);
      });
    });

    describe("editors", () => {
      it("auth_id は一意（メールアドレスは重なってよい）", async () => {
        const { run, count } = await setup(
          editor("e1", "sub-1"),
          editor("e2", "sub-2"),
        );
        expect(await count("editors")).toBe(2);
        expect(await rejection(run(editor("e3", "sub-1")))).toMatch(
          /UNIQUE constraint failed: editors\.auth_id/,
        );
      });

      it.each([
        [
          "空の auth_id",
          "'', 'a@example.com', 'admin'",
          "editors_auth_id_check",
        ],
        ["空のメールアドレス", "'s', '', 'admin'", "editors_email_check"],
        [
          "決まっていない役割",
          "'s', 'a@example.com', 'owner'",
          "editors_role_check",
        ],
      ])("%s を弾く", async (_, values, check) => {
        const { run } = await setup();
        const query = `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('e1', ${values}, '${T1}')`;
        expect(await rejection(run(query))).toMatch(
          new RegExp(`CHECK constraint failed: ${check}`),
        );
      });

      it("作成者・更新者の列はある編集者を指す", async () => {
        const { run } = await setup(collection());
        expect(await rejection(run(content()))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
        expect(await rejection(run(media()))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
        await run(editor());
        await run(content());
        expect(await rejection(run(contentLocale("ja", "a1", "zz")))).toMatch(
          /FOREIGN KEY constraint failed/,
        );
      });

      // 列ごとに、その列からだけ参照される編集者を作る。1 人が複数の列から参照されていると、
      // どれか 1 列が RESTRICT でなくなっても、残りの列のおかげでテストが通ってしまうため
      it.each([
        [
          "contents.created_by",
          [editor("e1"), editor("e2", "sub-2"), collection(), content()],
          "e1",
        ],
        [
          "content_locales.updated_by",
          [
            editor("e1"),
            editor("e2", "sub-2"),
            collection(),
            content(),
            contentLocale("ja", "a1", "e2"),
          ],
          "e2",
        ],
        ["media.created_by", [editor("e1"), media()], "e1"],
      ])("%s から参照されている編集者は消せない", async (_, rows, editorId) => {
        const { run, count } = await setup(...rows);
        const before = await count("editors");
        expect(
          await rejection(run(`DELETE FROM editors WHERE id = '${editorId}'`)),
        ).toMatch(/FOREIGN KEY constraint failed/);
        expect(await count("editors")).toBe(before);
      });
    });

    describe("api_keys", () => {
      it("正しい行は入る（失効日時は作成日時と同じか後）", async () => {
        const { run, count } = await setup();
        await run(
          apiKey("k1", `'サイト', '${HASH}', 'kiji_ab12', '${T1}', NULL`),
        );
        await run(
          apiKey(
            "k2",
            `'サイト', '${"b".repeat(64)}', 'kiji_abcdefgh', '${T1}', '${T1}'`,
          ),
        );
        await run(
          apiKey(
            "k3",
            `'サイト', '${"c".repeat(64)}', 'kiji_ab12', '${T1}', '${T2}'`,
          ),
        );
        expect(await count("api_keys")).toBe(3);
      });

      it("key_hash は一意", async () => {
        const { run } = await setup(
          apiKey("k1", `'a', '${HASH}', 'kiji_ab12', '${T1}', NULL`),
        );
        expect(
          await rejection(
            run(apiKey("k2", `'b', '${HASH}', 'kiji_cd34', '${T1}', NULL`)),
          ),
        ).toMatch(/UNIQUE constraint failed: api_keys\.key_hash/);
      });

      it.each([
        [
          "63 文字のハッシュ",
          `'a', '${"a".repeat(63)}', 'kiji_ab12', '${T1}', NULL`,
          "api_keys_key_hash_check",
        ],
        [
          "65 文字のハッシュ",
          `'a', '${"a".repeat(65)}', 'kiji_ab12', '${T1}', NULL`,
          "api_keys_key_hash_check",
        ],
        [
          "大文字を含むハッシュ",
          `'a', '${"A".repeat(64)}', 'kiji_ab12', '${T1}', NULL`,
          "api_keys_key_hash_check",
        ],
        [
          "16 進数でないハッシュ",
          `'a', '${"g".repeat(64)}', 'kiji_ab12', '${T1}', NULL`,
          "api_keys_key_hash_check",
        ],
        [
          "kiji_ だけの先頭",
          `'a', '${HASH}', 'kiji_', '${T1}', NULL`,
          "api_keys_key_prefix_check",
        ],
        [
          "短すぎる先頭",
          `'a', '${HASH}', 'kiji_abc', '${T1}', NULL`,
          "api_keys_key_prefix_check",
        ],
        [
          "長すぎる先頭",
          `'a', '${HASH}', 'kiji_abcdefghi', '${T1}', NULL`,
          "api_keys_key_prefix_check",
        ],
        [
          "kiji_ で始まらない先頭",
          `'a', '${HASH}', 'kijiXab12', '${T1}', NULL`,
          "api_keys_key_prefix_check",
        ],
        [
          "空の名前",
          `'', '${HASH}', 'kiji_ab12', '${T1}', NULL`,
          "api_keys_name_check",
        ],
        [
          "作成日時より前の失効日時",
          `'a', '${HASH}', 'kiji_ab12', '${T2}', '${T1}'`,
          "api_keys_revoked_at_check",
        ],
      ])("%s を弾く", async (_, values, check) => {
        const { run } = await setup();
        expect(await rejection(run(apiKey("k1", values)))).toMatch(
          new RegExp(`CHECK constraint failed: ${check}`),
        );
      });
    });
  });
}

/** 画像のフィールドの値の JSON */
const imageJson = (id: string) => `{"mediaId":"${id}","alt":""}`;

/**
 * 使用箇所にフィールドの ID を足すマイグレーション（0004。ADR 0026）が、前からある行を記事の JSON から正しく埋めることを確かめる。
 * `open` は全マイグレーションを当てた行のない DB を、`migrationSql` は名前の先頭が合うマイグレーションの文を返す
 */
export function describeMediaUsageFieldMigration(
  name: string,
  open: () => Promise<OpenedConstraintTestDatabase>,
  migrationSql: (prefix: string) => readonly string[],
): void {
  describe(`使用箇所にフィールドの ID を足すマイグレーション（${name}）`, () => {
    it("今あるフィールドの分だけを、全ロケールの下書きと公開中の中身から埋める", async () => {
      const { db, close } = await open();
      try {
        const run = (query: string) => db.run(sql.raw(query));
        const statements = [
          // 0004 を当てる前の形のテーブルに戻す
          "DROP TABLE media_usages",
          ...migrationSql("0000").filter((query) =>
            /CREATE (?:TABLE|INDEX) `media_usages/.test(query),
          ),
          editor(),
          collection(),
          `UPDATE collections SET fields = '[{"id":"cover"},{"id":"icon"}]', version = 2`,
          content(),
          ...["m1", "m2", "m3", "m4"].map((id) => media(id, `${id}.webp`)),
          // old は消したフィールド。icon の m1 は、ja の公開中と en の下書きで重なる
          `INSERT INTO content_locales (content_id, locale, draft_data, published_data, updated_at, updated_by, published_at, revised_at) VALUES ('a1', 'ja', '{"title":"a","cover":${imageJson("m1")},"old":${imageJson("m4")}}', '{"cover":${imageJson("m2")},"icon":${imageJson("m1")},"old":${imageJson("m4")}}', '${T1}', 'e1', '${T1}', '${T1}')`,
          `INSERT INTO content_locales (content_id, locale, draft_data, updated_at, updated_by) VALUES ('a1', 'en', '{"cover":${imageJson("m3")},"icon":${imageJson("m1")}}', '${T1}', 'e1')`,
          "INSERT INTO media_usages (content_id, media_id) VALUES ('a1', 'm1'), ('a1', 'm2'), ('a1', 'm3'), ('a1', 'm4')",
          ...migrationSql("0004"),
        ];
        for (const statement of statements) {
          // oxlint-disable-next-line no-await-in-loop -- 書いた順に実行する
          await run(statement);
        }

        const rows = await db.all<{ field_id: string; media_id: string }>(
          sql.raw(
            "SELECT field_id, media_id FROM media_usages WHERE content_id = 'a1' ORDER BY field_id, media_id",
          ),
        );
        expect(rows.map((row) => [row.field_id, row.media_id])).toEqual([
          ["cover", "m1"],
          ["cover", "m2"],
          ["cover", "m3"],
          ["icon", "m1"],
        ]);
        // 作り直したあとも外部キーが効き、消したフィールドの画像だけを消せる
        await run("DELETE FROM media WHERE id = 'm4'");
        expect(
          await rejection(run("DELETE FROM media WHERE id = 'm3'")),
        ).toMatch(/FOREIGN KEY constraint failed/);
      } finally {
        close?.();
      }
    });
  });
}
