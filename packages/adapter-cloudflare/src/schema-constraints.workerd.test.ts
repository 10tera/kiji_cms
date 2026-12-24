import * as schema from "@kiji/db";
// DB の制約のテストを、Miniflare のローカルの D1 で流す（libSQL では packages/db/src/constraints.test.ts）。
// D1 と libSQL で同じテストが通ることで、制約やトリガーの挙動の差を見つける（ADR 0019）
import { describeSchemaConstraints } from "@kiji/db/testing/constraints";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";

// 外部キーの子から順に消す（ON DELETE RESTRICT に当たらないように）
const TABLES_TO_CLEAR = [
  "media_usages",
  "content_locales",
  "contents",
  "media",
  "api_keys",
  "settings",
  "collections",
  "editors",
];

describeSchemaConstraints("D1", async () => {
  // 当て済みのマイグレーションは d1_migrations に記録されて飛ばされるので、毎回呼んでよい
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  // テストごとのストレージの分離に頼らず、行のない状態から始める
  await env.DB.batch(
    TABLES_TO_CLEAR.map((table) => env.DB.prepare(`DELETE FROM ${table}`)),
  );
  return { db: drizzle(env.DB, { schema }) };
});

describe("制約のテストの準備（D1）", () => {
  // テーブルを足したのに TABLES_TO_CLEAR に入れ忘れると、前のテストの行が残ってテストが互いに影響する
  it("TABLES_TO_CLEAR がマイグレーションで作るテーブルをすべて含む", async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('d1_migrations') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    ).all<{ name: string }>();
    expect(new Set(results.map((row) => row.name))).toEqual(
      new Set(TABLES_TO_CLEAR),
    );
  });
});
