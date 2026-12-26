import * as schema from "@kiji/db/schema";
// DB の制約のテストを、Miniflare のローカルの D1 で流す（libSQL では packages/db/src/constraints.test.ts）。
// D1 と libSQL で同じテストが通ることで、制約やトリガーの挙動の差を見つける（ADR 0019）
import {
  describeMediaUsageFieldMigration,
  describeSchemaConstraints,
  TABLES_IN_DELETE_ORDER,
} from "@kiji/db/testing/constraints";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, it } from "vitest";

async function open() {
  // 当て済みのマイグレーションは d1_migrations に記録されて飛ばされるので、毎回呼んでよい
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  // テストごとのストレージの分離に頼らず、行のない状態から始める
  await env.DB.batch(
    TABLES_IN_DELETE_ORDER.map((table) =>
      env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  return { db: drizzle(env.DB, { schema }) };
}

describeSchemaConstraints("D1", open);

describeMediaUsageFieldMigration("D1", open, (prefix) => {
  const migration = env.TEST_MIGRATIONS.find(({ name }) =>
    name.startsWith(prefix),
  );
  if (!migration) throw new Error(`${prefix} のマイグレーションがない`);
  return migration.queries;
});

describe("制約のテストの準備（D1）", () => {
  // テーブルを足したのに TABLES_IN_DELETE_ORDER に入れ忘れると、前のテストの行が残ってテストが互いに影響する
  it("TABLES_IN_DELETE_ORDER がマイグレーションで作るテーブルをすべて含む", async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    const { results } = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT IN ('d1_migrations') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
    ).all<{ name: string }>();
    expect(new Set(results.map((row) => row.name))).toEqual(
      new Set(TABLES_IN_DELETE_ORDER),
    );
  });
});

describe("設定の既定値のマイグレーション（D1）", () => {
  // 当て済みのマイグレーションは飛ばされ、ほかのテストが行を消していることもあるので、
  // applyD1Migrations の結果には頼らず、0002 の SQL を D1 でもう一度実行してから確かめる
  it("3 行を入れ、更新日時を保存する日時の形にする", async () => {
    await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
    const migration = env.TEST_MIGRATIONS.find(({ name }) =>
      name.startsWith("0002_seed_default_settings"),
    );
    if (!migration) throw new Error("0002_seed_default_settings がない");
    await env.DB.batch([
      env.DB.prepare("DELETE FROM settings"),
      ...migration.queries.map((query) => env.DB.prepare(query)),
    ]);
    const { results } = await env.DB.prepare(
      "SELECT key, value, updated_at FROM settings ORDER BY key",
    ).all<{ key: string; value: string; updated_at: string }>();
    expect(results.map(({ key, value }) => [key, value])).toEqual([
      ["defaultLocale", '"ja"'],
      ["locales", '["ja"]'],
      ["timeZone", '"Asia/Tokyo"'],
    ]);
    for (const { updated_at: updatedAt } of results) {
      expect(updatedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    }
  });
});
