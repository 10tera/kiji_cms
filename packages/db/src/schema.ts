// テーブルの定義（ADR 0014）。カラム名は snake_case、日時は ISO 8601 の文字列（ミリ秒 3 桁・末尾 Z）で持つ。
import { collectionKinds, editorRoles } from "@kiji/core";
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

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
    // リポジトリが読むときに検証する（DB の中身が壊れていても、検証していない値をサービスに渡さないため。ADR 0013）
    fields: text("fields", { mode: "json" }).$type<unknown>().notNull(),
    // 消したフィールドの ID の配列。記事の JSON には消したフィールドの値が残るので、同じ ID を足し直して古い値が
    // 復活しないように、使えない ID として覚えておく（ADR 0011 の論点 2・5）
    retiredFieldIds: text("retired_field_ids", { mode: "json" })
      .$type<unknown>()
      .notNull()
      .default([]),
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
    check(
      "collections_retired_field_ids_check",
      sql`json_valid(${table.retiredFieldIds}) AND json_type(${table.retiredFieldIds}) = 'array'`,
    ),
  ],
);

/**
 * 編集者 1 人（ADR 0011・0014）。認証（Cloudflare Access など前段のプロキシ）を通った人を、初めてアクセスしたときに登録する。
 * 誰が入れるかは認証の側で決めるので、ここでは「作成者」「更新者」の表示と役割のために記録する。
 * 作成者・更新者の列から参照されるので消さない。止めるときは Phase 3 の「無効にする」操作で行う（ADR 0020）。
 */
export const editors = sqliteTable(
  "editors",
  {
    // UUID v7（ADR 0014）。作成者・更新者の列はこの ID でつなぐ
    id: text("id").primaryKey(),
    // 認証基盤での ID（Access の JWT の `sub`）。Access 以外のプロキシの JWT も使えるように、名前を Access に寄せない（ADR 0012）。
    // メールアドレスは変わりうるので、編集者を見分けるのはこちら
    authId: text("auth_id").notNull().unique(),
    email: text("email").notNull(),
    // Phase 3 で役割を使い始めたあとに来た人は `editor` から始めるので、既定値は DB に持たず、登録するサービスが決める（ADR 0020）
    role: text("role", { enum: editorRoles }).notNull(),
    // 初めてアクセスした日時
    createdAt: text("created_at").notNull(),
  },
  (table) => [
    check("editors_auth_id_check", sql`${table.authId} <> ''`),
    check("editors_email_check", sql`${table.email} <> ''`),
    check(
      "editors_role_check",
      sql`${table.role} IN (${sql.raw(editorRoles.map((role) => `'${role}'`).join(", "))})`,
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
    // 作成した編集者の ID。編集者は消さないので、参照されている編集者の削除は拒む
    createdBy: text("created_by")
      .notNull()
      .references(() => editors.id, { onDelete: "restrict" }),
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

/**
 * コンテンツ 1 件のロケールごとの中身（ADR 0018）。MVP では既定のロケールの 1 行だけを使う。
 *
 * 状態は 2 つの JSON の列の有無で決め、状態の列は持たない（ADR 0014）。
 * 下書き: draft_data だけ／公開中: published_data だけ／公開中（下書きあり）: 両方
 */
export const contentLocales = sqliteTable(
  "content_locales",
  {
    // 記事を消したら、ロケールごとの中身も消す
    contentId: text("content_id")
      .notNull()
      .references(() => contents.id, { onDelete: "cascade" }),
    // ロケール（`ja`・`en` など）。使えるロケールの一覧は settings に持つ（ADR 0018）
    locale: text("locale").notNull(),
    // フィールドの ID をキーにした中身。形はコレクションのスキーマで決まり、core/domain が検証する
    draftData: text("draft_data", { mode: "json" }).$type<unknown>(),
    publishedData: text("published_data", { mode: "json" }).$type<unknown>(),
    // 楽観ロック用の連番（ADR 0014）。ロケールごとに別々に保存・公開するので、ロケールごとに持つ
    version: integer("version").notNull().default(1),
    updatedAt: text("updated_at").notNull(),
    // 初めて公開した日時（ブログの「投稿日」。ADR 0011）。「初めて」の日時なので、非公開にしても消さない
    publishedAt: text("published_at"),
    // 最後に公開した日時（「最終更新日」）
    revisedAt: text("revised_at"),
    // 最後に保存・公開・非公開をした編集者の ID
    updatedBy: text("updated_by")
      .notNull()
      .references(() => editors.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.contentId, table.locale] }),
    check("content_locales_locale_check", sql`${table.locale} <> ''`),
    // 両方とも空だと、下書き・公開中のどの状態にも当たらない
    check(
      "content_locales_data_presence_check",
      sql`${table.draftData} IS NOT NULL OR ${table.publishedData} IS NOT NULL`,
    ),
    // 公開中なら公開日時と改訂日時が必ずある（公開 API の並べ替えと返却で使う。ADR 0016）。
    // 逆向き（公開日時があれば公開中）は、非公開にしても公開日時を残すので縛らない
    check(
      "content_locales_published_dates_check",
      sql`${table.publishedData} IS NULL OR (${table.publishedAt} IS NOT NULL AND ${table.revisedAt} IS NOT NULL)`,
    ),
    check(
      "content_locales_draft_data_check",
      sql`${table.draftData} IS NULL OR (json_valid(${table.draftData}) AND json_type(${table.draftData}) = 'object')`,
    ),
    check(
      "content_locales_published_data_check",
      sql`${table.publishedData} IS NULL OR (json_valid(${table.publishedData}) AND json_type(${table.publishedData}) = 'object')`,
    ),
  ],
);

/**
 * CMS 全体の設定（ADR 0018）。キーと値（JSON）で持つ。
 * 例: `locales = ["ja", "en"]`・`defaultLocale = "ja"`・`timeZone = "Asia/Tokyo"`
 *
 * 設定を足すたびにマイグレーションが要らないように、キーの種類は DB では縛らない。
 * 値の形はキーごとに core/domain が検証する。
 * 値は必須なので、SQL の NULL に加えて JSON の null も弾く。
 */
export const settings = sqliteTable(
  "settings",
  {
    key: text("key").primaryKey(),
    value: text("value", { mode: "json" }).$type<unknown>().notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    check("settings_key_check", sql`${table.key} <> ''`),
    check(
      "settings_value_check",
      sql`json_valid(${table.value}) AND json_type(${table.value}) <> 'null'`,
    ),
  ],
);

/**
 * メディア（画像 1 枚）のメタデータ（ADR 0011・0014）。ファイルの中身は R2 などのストレージに `key` で置く。
 * alt は同じ画像でも使う場所ごとに違うので、ここではなく画像のフィールドに持つ（ADR 0011）。
 *
 * 受け付ける種類（JPEG・PNG・WebP・GIF・AVIF）とサイズの上限は、設定で変えられる（ADR 0034）か、あとで変えられるようにするので、
 * DB では縛らずアプリで確かめる。DB では、どの設定でもありえない値（空の文字列、整数でない値、0 以下の数）だけを弾く。
 * SQLite は INTEGER の列にも文字列や小数を入れられ、文字列は数との比較で常に大きいとされるので、`typeof` で型も確かめる。
 */
export const media = sqliteTable(
  "media",
  {
    // UUID v7（ADR 0014）。作ったときに振り、変えない。使用箇所（`media_usages`）はこの ID でつなぐ
    id: text("id").primaryKey(),
    // 公開 API の URL（`/v1/media/:key`）に出るので、推測できないランダムな名前にする（ADR 0016）
    key: text("key").notNull().unique(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    // 公開 API が画像のフィールドを `{ url, alt, width, height }` で返すので必須（ADR 0011）
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    createdAt: text("created_at").notNull(),
    // アップロードした編集者の ID
    createdBy: text("created_by")
      .notNull()
      .references(() => editors.id, { onDelete: "restrict" }),
  },
  (table) => [
    check("media_key_check", sql`${table.key} <> ''`),
    check("media_filename_check", sql`${table.filename} <> ''`),
    check("media_content_type_check", sql`${table.contentType} <> ''`),
    check(
      "media_size_check",
      sql`typeof(${table.size}) = 'integer' AND ${table.size} > 0`,
    ),
    check(
      "media_dimensions_check",
      sql`typeof(${table.width}) = 'integer' AND ${table.width} > 0 AND typeof(${table.height}) = 'integer' AND ${table.height} > 0`,
    ),
  ],
);

/**
 * どの記事が、どのフィールドで、どのメディアを使っているか（ADR 0014・0026）。使われているメディアを削除できないようにするためと、
 * メディアの使用箇所を見せる（`GET /api/media/:id`・削除できないときの 409 の `details`。ADR 0015）ために持つ。
 * 記事のどれかのロケールの下書きの中身か公開中の中身で使っていれば 1 組とする（ADR 0011・0018）。
 * 記録するのは、コレクションに今あるフィールドの分だけ。記事を保存するとき、この記事の組を同じ `batch` で書き直し、
 * フィールドを消すとき、そのフィールドの組を同じ `batch` で消す（記事の JSON には値が残る）。
 */
export const mediaUsages = sqliteTable(
  "media_usages",
  {
    // 記事を消したら、使っていた組も消え、メディアは「使われていない」扱いになる（ADR 0011）
    contentId: text("content_id")
      .notNull()
      .references(() => contents.id, { onDelete: "cascade" }),
    // フィールドは `collections.fields` の JSON の要素なので、外部キーは張れない
    fieldId: text("field_id").notNull(),
    // 使われているメディアは DB が消させない（ADR 0014）
    mediaId: text("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "restrict" }),
  },
  (table) => [
    // 1 つのフィールドでも、下書きと公開中や、ロケールごとで違う画像を使えるので、`media_id` も含める
    primaryKey({ columns: [table.contentId, table.fieldId, table.mediaId] }),
    // 主キーは `content_id` が先頭なので、メディアから使用箇所を引くとき（一覧・削除のときの RESTRICT の確認）のために別に持つ。
    // 記事単位で数えるときにインデックスだけで済むように、`content_id` も入れる
    index("media_usages_media_id_content_id_idx").on(
      table.mediaId,
      table.contentId,
    ),
    check("media_usages_field_id_check", sql`${table.fieldId} <> ''`),
  ],
);

/**
 * 公開 API の API キー 1 つ（ADR 0011・0014・0016）。キーの値は発行したときに一度だけ見せ、DB にはハッシュだけを残す。
 * 失効しても行は消さず、失効日時を入れる（ADR 0015）。MVP では 1 つのキーで全コレクションを読める（範囲と期限は Phase 2）。
 */
export const apiKeys = sqliteTable(
  "api_keys",
  {
    // UUID v7（ADR 0014）。作ったときに振り、変えない
    id: text("id").primaryKey(),
    // 一覧で用途を見分けるための名前
    name: text("name").notNull(),
    // キーの SHA-256 を 16 進数の小文字で持つ。リクエストのキーをハッシュにして、この列で引く（ADR 0016）。
    // キーそのものが推測できないほど長いので、遅いハッシュ（bcrypt など）や salt は使わない
    keyHash: text("key_hash").notNull().unique(),
    // キーの先頭の数文字（`kiji_` と 4〜8 文字）。値を見せられない一覧で、どのキーかを見分けるために持つ
    keyPrefix: text("key_prefix").notNull(),
    createdAt: text("created_at").notNull(),
    // 失効した日時。NULL なら有効
    revokedAt: text("revoked_at"),
  },
  (table) => [
    check("api_keys_name_check", sql`${table.name} <> ''`),
    check(
      "api_keys_key_hash_check",
      sql`length(${table.keyHash}) = 64 AND ${table.keyHash} NOT GLOB '*[^0-9a-f]*'`,
    ),
    // LIKE では `_` が任意の 1 文字になるので、先頭の 5 文字を直接比べる。
    // 長さは `kiji_` と 4〜8 文字に限る。発行のバグでキー全体が入り、平文のキーが DB に残る（一覧で返る）のを防ぐ
    check(
      "api_keys_key_prefix_check",
      sql`substr(${table.keyPrefix}, 1, 5) = 'kiji_' AND length(${table.keyPrefix}) BETWEEN 9 AND 13`,
    ),
    // 日時は形式を固定した ISO 8601 の文字列（ADR 0014）なので、文字列のまま比べられる
    check(
      "api_keys_revoked_at_check",
      sql`${table.revokedAt} IS NULL OR ${table.revokedAt} >= ${table.createdAt}`,
    ),
  ],
);
