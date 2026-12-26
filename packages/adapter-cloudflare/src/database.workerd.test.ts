import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { beforeEach, describe, expect, it } from "vitest";
import { createD1Database } from "./database";

// Miniflare のローカルの D1 で、Drizzle の D1 版と D1 の batch が実際に動くかを確かめる（偽物での確認は database.test.ts）。
// テスト専用のテーブル。kiji のスキーマやリポジトリに左右されずに、Drizzle の D1 版と D1 の batch の挙動だけを確かめるため
const items = sqliteTable("items", {
  id: integer("id").primaryKey(),
  count: integer("count").notNull(),
});

beforeEach(async () => {
  await env.DB.exec(
    "CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY, count INTEGER NOT NULL)",
  );
  await env.DB.exec("DELETE FROM items");
});

describe("createD1Database (workerd)", () => {
  it("batch に渡した文をまとめて実行する", async () => {
    const database = createD1Database(env.DB);
    const { db } = database;

    await database.batch([
      db.insert(items).values({ id: 1, count: 1 }),
      db.insert(items).values({ id: 2, count: 2 }),
      db.update(items).set({ count: 10 }).where(eq(items.id, 1)),
    ]);

    expect(await db.select().from(items).orderBy(items.id)).toEqual([
      { id: 1, count: 10 },
      { id: 2, count: 2 },
    ]);
  });

  // batch を 1 つのトランザクションとして使う前提（AGENTS.md「トランザクションは D1 の batch 前提」）を固定する
  it("batch の途中の文が失敗したら、それより前の文も取り消される", async () => {
    const database = createD1Database(env.DB);
    const { db } = database;
    await db.insert(items).values({ id: 1, count: 1 });

    await expect(
      database.batch([
        db.update(items).set({ count: 99 }).where(eq(items.id, 1)),
        // 主キーが重なるので失敗する
        db.insert(items).values({ id: 1, count: 2 }),
      ]),
    ).rejects.toThrow("UNIQUE constraint failed");

    expect(await db.select().from(items)).toEqual([{ id: 1, count: 1 }]);
  });
});
