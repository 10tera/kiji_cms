# @kiji/db

Drizzle のスキーマ・マイグレーションと、リポジトリの Drizzle による実装を置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」、[ADR 0013](../../docs/decisions/0013-backend-structure.md)）。

- 入口は 2 つ。`@kiji/db` は `Database`（D1 や libSQL の Drizzle）からリポジトリの束を作る `createRepositories` と `Database` の型、`@kiji/db/schema` はテーブルの定義（Drizzle を作る入口とテストだけが使う）
- 依存の向きは `db` → `core`。リポジトリのインターフェースと役割の一覧などは `@kiji/core` のものを使い、`core` からは `db` を import しない

- SQLite 方言だけを使う（D1・libSQL・better-sqlite3 で同じスキーマを使うため）
- Cloudflare 固有の API（`drizzle-orm/d1` など）には触れない。D1 から Drizzle を作る処理は `packages/adapter-cloudflare` に置く
- マイグレーションは `pnpm db:generate`（ルートから実行できる）で `migrations/` に出力する。`src/schema.ts` を変えたら、生成し直すのではなく、差分のマイグレーションを足す（`--name` で中身の分かる名前を付ける）
- Drizzle のスキーマで書けないもの（トリガー・既定の行）は、空のマイグレーションを作って SQL を書く（ルートで `pnpm db:generate --custom --name add_version_triggers` のように実行する）
- 生成された SQL にテーブルの作り直し（`__new_xxx` を作り、`DROP TABLE` してから名前を変える）が入っていたら、そのまま使わない。CHECK 制約の付いた列を足すだけなら、作り直さずに `ALTER TABLE ... ADD COLUMN` に列の制約として書く（`0003_add_retired_field_ids.sql`）。作り直しが要るときは、次の 2 点を手で直す
  - SQLite の `DROP TABLE` はそのテーブルのトリガーも消す。トリガーは drizzle-kit の記録に載らないので、作り直したテーブルのトリガー（楽観ロックなど）を作り直す SQL を同じマイグレーションに足す
  - drizzle-kit は `PRAGMA foreign_keys=OFF` を出すが、D1 はトランザクションの中でこれを切り替えられない。外部キーが効いたまま親のテーブルを DROP すると、`ON DELETE CASCADE` で子の行が消えるおそれがあるので、`PRAGMA defer_foreign_keys = on` を使う形に直す
- `content_locales`・`collections` には楽観ロックのトリガー（`0001_add_version_triggers.sql`）があり、版が「今の版 + 1」でない更新をエラーにする（ADR 0014）
  - この 2 つのテーブルの更新は、データを直すマイグレーションも含めて、すべて版を +1 する
  - 更新の `WHERE` に `version = 読んだ版` を付けない。付けると、食い違ったときに 0 行の更新になってトリガーが動かず、エラーにならない
  - `INSERT OR REPLACE`（`REPLACE INTO`）は使わない。削除と挿入として扱われて UPDATE のトリガーが動かず、版も 1 に戻る（`ON CONFLICT DO UPDATE` ならトリガーが動く）
- `migrations/meta/` は drizzle-kit が差分を出すための記録なので、手で直さない（oxfmt の対象からも外してある）

テーブルの設計は [ADR 0014](../../docs/decisions/0014-db-design.md)（と、中身をロケールごとに持つ [ADR 0018](../../docs/decisions/0018-i18n-and-timezone.md)）のとおり。`src/schema.ts` に TODO.md の Phase 1「DB 設計」の順に足していく。
