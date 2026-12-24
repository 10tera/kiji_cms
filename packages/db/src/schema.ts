// テーブルの定義（ADR 0014）。カラム名は snake_case、日時は ISO 8601 の文字列（ミリ秒 3 桁・末尾 Z）で持つ。
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** コレクションの形式（ADR 0010）。作ったあとは変えられない（ADR 0011） */
export const collectionKinds = ["list", "object"] as const;

/**
 * コレクション 1 つ。フィールド定義は JSON で持ち、スキーマを変えても DB のマイグレーションを要しない。
 */
export const collections = sqliteTable(
  "collections",
  {
    // UUID v7（ADR 0014）。作ったときに振り、変えない
    id: text("id").primaryKey(),
    // URL に使う名前（`blogs` など）。変えられるが、重ならない（ADR 0011）
    name: text("name").notNull().unique(),
    // 画面に出す表示名
    label: text("label").notNull(),
    kind: text("kind", { enum: collectionKinds }).notNull(),
    // フィールド定義の配列。並び順は配列の順。中身の型は core/domain が持ち、
    // リポジトリが読むときに検証する（db から core の型に依存しないため。ADR 0013）
    fields: text("fields", { mode: "json" }).$type<unknown>().notNull(),
    // 楽観ロック用の連番。更新のたびに 1 ずつ増やす（食い違いはトリガーで弾く。ADR 0014）
    version: integer("version").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    // アプリの検証をすり抜けた値でも、DB に入らないようにする
    // CHECK の中ではパラメータを使えないので、値は collectionKinds から SQL のリテラルとして埋め込む
    // （collectionKinds はコードの中の定数なので、外からの値は混ざらない）
    check(
      "collections_kind_check",
      sql`${table.kind} IN (${sql.raw(collectionKinds.map((kind) => `'${kind}'`).join(", "))})`,
    ),
    check(
      "collections_fields_check",
      sql`json_valid(${table.fields}) AND json_type(${table.fields}) = 'array'`,
    ),
  ],
);
