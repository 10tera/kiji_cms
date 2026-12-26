// リポジトリのテストを、メモリ上の libSQL で流す（D1 では adapter-cloudflare の repositories.workerd.test.ts）
import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createRepositories } from "./repositories";
import { describeRepositories } from "./repository-suite";
import { createTestDatabase } from "./testing";

async function open() {
  // 呼ぶたびに別の DB になり、マイグレーションで入る行（設定の既定値）のほかに行はない
  const { db, close } = await createTestDatabase();
  return {
    db,
    repositories: createRepositories({
      db,
      batch: (queries) => db.batch(queries),
    }),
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
