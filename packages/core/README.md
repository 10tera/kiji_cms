# @kiji/core

kiji のドメインロジック（スキーマ定義、コンテンツ操作、権限、バリデーション）と、アダプタのインターフェースを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- Cloudflare 固有の API（`D1Database`、`env.DB` など）には触れない。アダプタのインターフェース越しに使う。`scripts/check-boundaries.sh` でチェックする
- 以前の `backend/src` の層構造（domain / application / infrastructure / presentation）は、このパッケージと各 API パッケージに引き継ぐ。各層をどのパッケージに置くかは、中身を足すときに決める
- 公開する API は `src/index.ts` から re-export し、`package.json` の `exports` に載せる

## 中身

- `src/domain/adapters/`: アダプタのインターフェース（Storage / ResponseCache / Auth / Clock）と、それらとリポジトリの束をまとめた `Adapters`（[ADR 0007](../../docs/decisions/0007-adapter-interfaces.md)）
- `src/domain/repositories.ts`: リポジトリの束 `Repositories` のインターフェース。実装（Drizzle）は `packages/db` に置き、core は Drizzle と `@kiji/db` に依存しない（[ADR 0013](../../docs/decisions/0013-backend-structure.md)。`scripts/check-boundaries.sh` でチェックする）
- `src/infrastructure/`: どの環境でも同じになるアダプタの実装（`systemClock`、何もしない `noOpResponseCache`、誰も認証しない `noEditorAuth`、書き込みを拒む `readOnlyStorage`）。環境ごとに違う実装は `packages/adapter-*` に置く

型は Web 標準のもの（`Request`・`Response`・`ReadableStream`）だけを使い、Node や Workers の型は読み込まない（`tsconfig.json` の `lib` と `types`）。
