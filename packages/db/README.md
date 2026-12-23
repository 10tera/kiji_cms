# @kiji/db

Drizzle のスキーマとマイグレーションを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- SQLite 方言だけを使う（D1・libSQL・better-sqlite3 で同じスキーマを使うため）
- Cloudflare 固有の API（`drizzle-orm/d1` など）には触れない。D1 から Drizzle を作る処理は `packages/adapter-cloudflare` に置く
- マイグレーションは `pnpm db:generate`（ルートから実行できる）で `migrations/` に出力する

今の `src/schema.ts` は空（サンプルの `employees` は消した）。テーブルの設計は Phase 1 の「DB 設計」で ADR として提案する。
