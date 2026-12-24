// テーブルの定義（ADR 0014）。カラム名は snake_case、日時は ISO 8601 の文字列（ミリ秒 3 桁・末尾 Z）で持つ。
import { sql } from "drizzle-orm";
import {
  check,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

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

/**
 * コンテンツ 1 件のうち、ロケールで共通のもの（ADR 0018）。中身（下書き・公開中）は content_locales に持つ。
 */
export const contents = sqliteTable(
  "contents",
  {
    // UUID v7（ADR 0014）。作ったときに振り、変えない。参照やメディアの使用箇所はこの ID でつなぐ（ADR 0010）
    id: text("id").primaryKey(),
    // コレクションを消したら中身も消す（コレクションは中身ごと削除する。ADR 0011）
    collectionId: text("collection_id")
      .notNull()
      .references(() => collections.id, { onDelete: "cascade" }),
    // 公開 API で引くためのスラッグ。あとから変えられる（ADR 0010）。オブジェクト形式は NULL
    slug: text("slug"),
    createdAt: text("created_at").notNull(),
    // 作成した編集者の ID。editors テーブルを足すときに外部キーにする
    createdBy: text("created_by").notNull(),
  },
  (table) => [
    // 空の文字列は NULL と違って下の部分インデックスに掛からず、「スラッグのない行は 1 つだけ」をすり抜けるので弾く。
    // 使える文字（英小文字・数字・`-`・`_`。ADR 0010）は Valibot の検証で縛る
    check(
      "contents_slug_check",
      sql`${table.slug} IS NULL OR ${table.slug} <> ''`,
    ),
    // スラッグはコレクションの中で重ならない。SQLite の一意インデックスは NULL 同士を別物として扱うので、
    // スラッグのない行（オブジェクト形式）はこのインデックスでは縛られない
    uniqueIndex("contents_collection_slug_unique").on(
      table.collectionId,
      table.slug,
    ),
    // オブジェクト形式のコレクションには、スラッグのない行を 1 つだけ入れる（ADR 0014）
    uniqueIndex("contents_collection_object_unique")
      .on(table.collectionId)
      .where(sql`${table.slug} IS NULL`),
  ],
);
