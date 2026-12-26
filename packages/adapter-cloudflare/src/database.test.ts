import { eq, sql } from "drizzle-orm";
import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { createD1Database } from "./database";

// D1 の本物は workerd でしか動かないので、Drizzle が呼ぶメソッド（prepare・bind・batch など）だけを持つ偽物で確かめる。
// 本物の D1（Miniflare のローカル版）での確認は database.workerd.test.ts で行う
// テスト専用のテーブル。kiji のスキーマやリポジトリに左右されずに、Drizzle の D1 版と D1 の batch の挙動だけを確かめるため
const items = sqliteTable("items", {
  id: integer("id").primaryKey(),
  count: integer("count").notNull(),
});

interface Statement {
  sql: string;
  params: unknown[];
}

function createFakeD1() {
  const batches: Statement[][] = [];
  const result = { results: [], success: true, meta: {} };
  const prepare = (query: string, params: unknown[] = []) => ({
    sql: query,
    params,
    bind: (...values: unknown[]) => prepare(query, values),
    run: async () => result,
    all: async () => result,
    raw: async () => [],
    first: async () => null,
  });
  const d1 = {
    prepare: (query: string) => prepare(query),
    batch: async (statements: Statement[]) => {
      batches.push(
        statements.map(({ sql: s, params }) => ({ sql: s, params })),
      );
      return statements.map(() => result);
    },
  };
  // 偽物は D1Database の一部のメソッドしか持たないので、型を合わせるために変換する
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- テスト用の偽物で、Drizzle が呼ぶメソッドだけを実装している
  return { d1: d1 as unknown as D1Database, batches };
}

describe("createD1Database", () => {
  it("batch に渡した文を、D1 の batch 1 回にまとめて送る", async () => {
    const { d1, batches } = createFakeD1();
    const database = createD1Database(d1);
    const { db } = database;

    await database.batch([
      db.update(items).set({ count: 1 }).where(eq(items.id, 10)),
      db.delete(items).where(eq(items.id, 20)),
    ]);

    expect(batches).toEqual([
      [
        {
          sql: 'update "items" set "count" = ? where "items"."id" = ?',
          params: [1, 10],
        },
        { sql: 'delete from "items" where "items"."id" = ?', params: [20] },
      ],
    ]);
  });

  // drizzle-orm 0.45.2 の挙動を固定しておく。上げてこのテストが落ちたら、生の SQL を batch に渡せるようになったか確かめて、
  // core の Database と createD1Database のコメントを直す
  it("値を埋め込んだ生の SQL を batch に渡すと失敗する", async () => {
    const { d1 } = createFakeD1();
    const database = createD1Database(d1);

    await expect(
      database.batch([database.db.run(sql`update items set count = ${1}`)]),
    ).rejects.toThrow(TypeError);
  });
});
