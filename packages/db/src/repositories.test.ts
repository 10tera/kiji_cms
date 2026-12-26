// リポジトリのテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の repositories.workerd.test.ts）
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import type { Database } from "./database";
import { createPublicRepositories, createRepositories } from "./repositories";
import { describeRepositories } from "./repository-suite";
import { createTestDatabase } from "./testing";

async function open() {
  // 呼ぶたびに別の DB になり、マイグレーションで入る行（設定の既定値）のほかに行はない
  const { db, close } = await createTestDatabase();
  const database: Database = { db, batch: (queries) => db.batch(queries) };
  return {
    db,
    repositories: createRepositories(database),
    publicRepositories: createPublicRepositories(database),
    query: (statement: string) => db.all(sql.raw(statement)),
    close,
  };
}

describeRepositories("libSQL", open);

// DB の行を直接書き換えるテスト。リポジトリを通さないと作れない状態なので、libSQL でだけ確かめる
describe("collections: DB の中身が壊れているとき（libSQL）", () => {
  it.each([
    [
      "知らない種類のフィールド",
      '[{"id":"a","label":"A","required":false,"type":"richText"}]',
    ],
    [
      "ID が重なるフィールド",
      '[{"id":"a","label":"A","required":false,"type":"date"},{"id":"a","label":"B","required":false,"type":"image"}]',
    ],
  ])(
    "%sを持つコレクションは、検証していない値を返さずに例外にする",
    async (_label, fields) => {
      const { db, repositories, close } = await open();
      try {
        await db.run(
          sql`INSERT INTO collections (id, name, label, kind, fields, version, created_at, updated_at) VALUES ('c1', 'broken', '壊れた', 'list', ${fields}, 1, '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
        );

        await expect(
          repositories.collections.findByName("broken"),
        ).rejects.toThrow(/フィールド定義が壊れています: broken/);
        await expect(repositories.collections.list()).rejects.toThrow(
          /フィールド定義が壊れています/,
        );
      } finally {
        close();
      }
    },
  );
});

describe("collections: 消したフィールドの ID が壊れているとき（libSQL）", () => {
  it("文字列でない値があれば、検証していない値を返さずに例外にする", async () => {
    const { query, repositories, close } = await open();
    try {
      await query(
        `INSERT INTO collections (id, name, label, kind, fields, retired_field_ids, created_at, updated_at) VALUES ('c1', 'broken', '壊れた', 'list', '[]', '[1]', '2026-12-24T00:00:00.000Z', '2026-12-24T00:00:00.000Z')`,
      );

      await expect(
        repositories.collections.findByName("broken"),
      ).rejects.toThrow(/消したフィールドの ID が壊れています: broken/);
    } finally {
      close();
    }
  });
});

describe("contents: DB の中身が壊れているとき（libSQL）", () => {
  it.each(["draft_data", "published_data"])(
    "%s に知らない形の値があれば、検証していない値を返さずに例外にする",
    async (column) => {
      const { query, repositories, close } = await open();
      try {
        const now = "2026-12-24T00:00:00.000Z";
        await query(
          `INSERT INTO editors (id, auth_id, email, role, created_at) VALUES ('e1', 'auth-1', 'a@example.com', 'admin', '${now}')`,
        );
        await query(
          `INSERT INTO collections (id, name, label, kind, fields, created_at, updated_at) VALUES ('c1', 'blogs', 'ブログ', 'list', '[]', '${now}', '${now}')`,
        );
        await query(
          `INSERT INTO contents (id, collection_id, slug, created_at, created_by) VALUES ('a1', 'c1', 'first', '${now}', 'e1')`,
        );
        await query(
          `INSERT INTO content_locales (content_id, locale, ${column}, updated_at, updated_by, published_at, revised_at) VALUES ('a1', 'ja', '{"title":["a"]}', '${now}', 'e1', '${now}', '${now}')`,
        );

        await expect(
          repositories.contents.findById("c1", "a1", "ja"),
        ).rejects.toThrow(/コンテンツの中身が壊れています: a1（ja）/);
      } finally {
        close();
      }
    },
  );
});
