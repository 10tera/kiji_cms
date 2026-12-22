# @kiji/core

kiji のドメインロジック（スキーマ定義、コンテンツ操作、権限、バリデーション）と、アダプタのインターフェースを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- Cloudflare 固有の API（`D1Database`、`env.DB` など）には触れない。アダプタのインターフェース越しに使う。`scripts/check-boundaries.sh` でチェックする
- `backend/src` の層構造（domain / application / infrastructure / presentation）は、このパッケージと各 API パッケージに引き継ぐ。各層をどのパッケージに置くかは、中身を足すときに決める
- 公開する API は `src/index.ts` から re-export し、`package.json` の `exports` に載せる

ソースコードは、最初の中身（TODO.md の「アダプタのインターフェース」）を足すときに `src/` と `tsconfig.json`（`../../tsconfig.base.json` を継承）と一緒に作る。
