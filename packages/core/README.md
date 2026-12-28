# @kiji/core

kiji のドメインロジック（スキーマ定義、コンテンツ操作、権限、バリデーション）と、アダプタのインターフェースを置くパッケージ（[docs/architecture.md](../../docs/architecture.md#ディレクトリ構成目標) の「ディレクトリ構成（目標）」）。

- Cloudflare 固有の API（`D1Database`、`env.DB` など）には触れない。アダプタのインターフェース越しに使う。`scripts/check-boundaries.sh` でチェックする
- 以前の `backend/src` の層構造（domain / application / infrastructure / presentation）は、このパッケージと各 API パッケージに引き継ぐ。各層をどのパッケージに置くかは、中身を足すときに決める
- 入口は 3 つ（[ADR 0013](../../docs/decisions/0013-backend-structure.md)）。ほかのパッケージは、ここから re-export したものだけを使う
  - `@kiji/core`（`src/index.ts`）: ドメインのモデルとルール、アダプタの部品のインターフェースと、どの環境でも同じ実装。ブラウザでも動くものだけを置き、管理画面はこの入口だけを使う
  - `@kiji/core/admin`（`src/admin.ts`）: 管理用のサービスと、それに渡す `Adapters`・`Repositories`
  - `@kiji/core/public`（`src/public.ts`）: 公開用の読み取りサービスと、それに渡す `PublicAdapters`・`PublicRepositories`。public-worker でしか使わないアダプタの実装（`noEditorAuth`・`readOnlyStorage`）もここから出す
  - `api-public` は `@kiji/core/public` だけを、管理画面は `@kiji/core` だけを使う（`scripts/check-boundaries.sh` でチェックする）。`api-public` が使うドメインのものは `src/public.ts` から re-export する。`api-admin` には同じ縛りがなく、ドメインのものは `@kiji/core` から使う
- ほかに、テスト専用の `@kiji/core/testing/dates`（`src/date-suite.ts`）がある。日付と時刻のロジックの単体テストを workerd でも流すためのもので、`*.test.ts` からだけ使う（`scripts/check-boundaries.sh` でチェックする）

## 中身

- `src/domain/adapters/`: アダプタのインターフェース（Storage / ResponseCache / Auth / Clock）と、それらとリポジトリの束をまとめた `Adapters`（[ADR 0007](../../docs/decisions/0007-adapter-interfaces.md)）
- `src/domain/repositories.ts`: リポジトリの束 `Repositories` のインターフェース。実装（Drizzle）は `packages/db` に置き、core は Drizzle と `@kiji/db` に依存しない（[ADR 0013](../../docs/decisions/0013-backend-structure.md)。`scripts/check-boundaries.sh` でチェックする）
- `src/infrastructure/`: どの環境でも同じになるアダプタの実装（`systemClock`、何もしない `noOpResponseCache`、誰も認証しない `noEditorAuth`、書き込みを拒む `readOnlyStorage`（この 2 つは `@kiji/core/public` から出す）、API のテストで使うメモリ上の `createMemoryStorage` と固定の時刻の `fixedClock`）。環境ごとに違う実装は `packages/adapter-*` に置く

型は Web 標準のもの（`Request`・`Response`・`ReadableStream`）だけを使い、Node や Workers の型は読み込まない（`tsconfig.json` の `lib` と `types`）。
