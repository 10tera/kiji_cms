# @kiji/db

Drizzle のスキーマとマイグレーションを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- SQLite 方言だけを使う（D1・libSQL・better-sqlite3 で同じスキーマを使うため）
- Cloudflare 固有の API（`drizzle-orm/d1` など）には触れない。D1 から Drizzle を作る処理は `packages/adapter-cloudflare` に置く
- マイグレーションは `pnpm db:generate`（ルートから実行できる）で `migrations/` に出力する。`src/schema.ts` を変えたら、生成し直すのではなく、差分のマイグレーションを足す（`--name` で中身の分かる名前を付ける）
- Drizzle のスキーマで書けないもの（トリガー・既定の行）は、空のマイグレーションを作って SQL を書く（ルートで `pnpm db:generate --custom --name add_version_triggers` のように実行する）
- 生成された SQL にテーブルの作り直し（`__new_xxx` を作り、`DROP TABLE` してから名前を変える）が入っていたら、そのまま使わずに次の 2 点を手で直す
  - SQLite の `DROP TABLE` はそのテーブルのトリガーも消す。トリガーは drizzle-kit の記録に載らないので、作り直したテーブルのトリガー（楽観ロックなど）を作り直す SQL を同じマイグレーションに足す
  - drizzle-kit は `PRAGMA foreign_keys=OFF` を出すが、D1 はトランザクションの中でこれを切り替えられない。外部キーが効いたまま親のテーブルを DROP すると、`ON DELETE CASCADE` で子の行が消えるおそれがあるので、`PRAGMA defer_foreign_keys = on` を使う形に直す
- `migrations/meta/` は drizzle-kit が差分を出すための記録なので、手で直さない（oxfmt の対象からも外してある）

テーブルの設計は [ADR 0014](../../docs/decisions/0014-db-design.md)（と、中身をロケールごとに持つ [ADR 0018](../../docs/decisions/0018-i18n-and-timezone.md)）のとおり。`src/schema.ts` に TODO.md の Phase 1「DB 設計」の順に足していく。
