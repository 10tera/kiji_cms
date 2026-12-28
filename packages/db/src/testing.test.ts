import { sql } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vitest";
import { collections, editors, settings } from "./schema";
import { createTestDatabase, type TestDatabase } from "./testing";

describe("createTestDatabase", () => {
  let current: { db: TestDatabase; close: () => void } | undefined;

  afterEach(() => {
    current?.close();
    current = undefined;
  });

  async function open(): Promise<TestDatabase> {
    current = await createTestDatabase();
    return current.db;
  }

  it("全マイグレーションのテーブルとトリガーがある", async () => {
    const db = await open();
    const rows = await db.all<{ type: string; name: string }>(
      sql`SELECT type, name FROM sqlite_master WHERE type IN ('table', 'trigger') AND name NOT LIKE 'sqlite_%' AND name <> '__drizzle_migrations' ORDER BY type, name`,
    );
    expect(rows).toEqual([
      { type: "table", name: "api_keys" },
      { type: "table", name: "collections" },
      { type: "table", name: "content_locales" },
      { type: "table", name: "contents" },
      { type: "table", name: "editors" },
      { type: "table", name: "media" },
      { type: "table", name: "media_usages" },
      { type: "table", name: "settings" },
      { type: "trigger", name: "collections_version_check" },
      { type: "trigger", name: "content_locales_version_check" },
    ]);
  });

  it("外部キーの制約が有効になっている", async () => {
    const db = await open();
    const [row] = await db.all<{ foreign_keys: number }>(
      sql`PRAGMA foreign_keys`,
    );
    expect(row?.foreign_keys).toBe(1);
  });

  it("呼ぶたびに別の DB になる", async () => {
    const first = await createTestDatabase();
    const second = await createTestDatabase();
    try {
      await first.db.insert(editors).values({
        id: "e1",
        authId: "sub-1",
        email: "a@example.com",
        role: "admin",
        createdAt: "2026-12-24T00:00:00.000Z",
      });
      expect(await first.db.$count(editors)).toBe(1);
      expect(await second.db.$count(editors)).toBe(0);
    } finally {
      first.close();
      second.close();
    }
  });

  it("マイグレーションで設定の既定値の行が入る（ADR 0018・0034）", async () => {
    const db = await open();
    const rows = await db.select().from(settings).orderBy(settings.key);
    expect(rows.map(({ key, value }) => [key, value])).toEqual([
      ["defaultLocale", "ja"],
      ["locales", ["ja"]],
      ["maxMediaSize", 10_485_760],
      ["timeZone", "Asia/Tokyo"],
    ]);
    // 更新日時は保存する日時の形（UTC・ミリ秒 3 桁・末尾 Z）でなければならない
    for (const { updatedAt } of rows) {
      expect(updatedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    }
  });

  // @libsql/client は `:memory:` で transaction() を呼ぶと接続を作り直してデータが消える。batch がそうならないことを固める
  it("成功した batch の書き込みが同じ DB に残る", async () => {
    const db = await open();
    const base = {
      label: "ブログ",
      kind: "list" as const,
      fields: [],
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    };
    await db.batch([
      db.insert(collections).values({ ...base, id: "c1", name: "blogs" }),
      db.insert(collections).values({ ...base, id: "c2", name: "news" }),
    ]);
    expect(await db.$count(collections)).toBe(2);
  });

  it("batch の途中でエラーになれば全体が取り消される", async () => {
    const db = await open();
    const collection = {
      id: "c1",
      name: "blogs",
      label: "ブログ",
      kind: "list" as const,
      fields: [],
      createdAt: "2026-12-24T00:00:00.000Z",
      updatedAt: "2026-12-24T00:00:00.000Z",
    };
    // 2 つ目は name の一意の制約で失敗する
    await expect(
      db.batch([
        db.insert(collections).values(collection),
        db.insert(collections).values({ ...collection, id: "c2" }),
      ]),
    ).rejects.toThrow(/UNIQUE constraint failed: collections\.name/);
    expect(await db.$count(collections)).toBe(0);
  });
});
