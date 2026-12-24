# @kiji/db

Drizzle のスキーマとマイグレーションを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- SQLite 方言だけを使う（D1・libSQL・better-sqlite3 で同じスキーマを使うため）
- Cloudflare 固有の API（`drizzle-orm/d1` など）には触れない。D1 から Drizzle を作る処理は `packages/adapter-cloudflare` に置く
- マイグレーションは `pnpm db:generate`（ルートから実行できる）で `migrations/` に出力する

テーブルの設計は [ADR 0014](../../docs/decisions/0014-db-design.md)（と、中身をロケールごとに持つ [ADR 0018](../../docs/decisions/0018-i18n-and-timezone.md)）のとおり。`src/schema.ts` に TODO.md の Phase 1「DB 設計」の順に足していく。
