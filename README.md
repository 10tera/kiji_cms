# kiji

Cloudflare ファーストで、日本語を第一に考えたセルフホスト型のヘッドレス CMS です。microCMS の代わりに、Cloudflare の無料〜少額のプランの中で動かせることを目指しています。管理画面とコンテンツは多言語にも対応する予定です。

> **開発中です。** 今は土台を作り直している段階（TODO.md の Phase 0）で、CMS としてはまだ使えません。進み具合は [TODO.md](TODO.md) を見てください。

## 構成

管理系と公開 API を、別の Worker・別のホスト名に分けます。

```
admin.<domain>  ─[Cloudflare Access]─→ admin-worker
                                        ├─ 管理画面 SPA（静的アセット）
                                        └─ /api/*  管理 API（書き込み）
                                                │
                                          D1 / R2（共有）
                                                │
api.<domain>    ────────────────────→ public-worker
                                        └─ /v1/*   公開 API（読み取り専用）
```

| ディレクトリ | 内容 |
|---|---|
| `apps/admin-worker` | 管理画面と管理 API を配信する Worker |
| `apps/public-worker` | 公開 API の Worker |
| `packages/core` | ドメインのロジックと、アダプタのインターフェース（DB・ストレージ・認証など） |
| `packages/db` | Drizzle のスキーマとマイグレーション |
| `packages/api-admin` | 管理 API（Hono） |
| `packages/api-public` | 公開 API（Hono。読み取り専用） |
| `packages/admin-ui` | 管理画面（React の SPA。Vite + TanStack Router） |
| `packages/adapter-cloudflare` | Cloudflare（D1・R2・Access）のアダプタ |

`core`・`db`・`api-*`・`admin-ui` は Cloudflare 固有の API に直接触れず、アダプタを通して使います。将来、Cloudflare 以外の環境にも移せるようにするためです。方針の詳細は [docs/architecture.md](docs/architecture.md) にあります。

## 必要なもの

- [mise](https://mise.jdx.dev/)（Node と pnpm のバージョンは `mise.toml` で固定しています）
- Git

## はじめかた

```bash
# mise.toml の Node と pnpm を入れる
mise install

# 依存を入れる（prepare スクリプトで Git のフックも入る）
pnpm install
```

### ローカルで動かす

D1・R2 は、ローカルでは Miniflare の代替が使われます。Cloudflare のアカウントは要りません。データはリポジトリのルートの `.wrangler/state` に置かれ、admin-worker と public-worker で共有します。

```bash
# ローカル用の認証を有効にする（Cloudflare Access を通らずに管理 API を呼べる。localhost でだけ効く）
cp apps/admin-worker/.dev.vars.example apps/admin-worker/.dev.vars

# ローカルの D1 にマイグレーションを当てる（マイグレーションを足したときも実行する）
pnpm db:migrate:local

# 管理画面と admin-worker を一緒に動かす（http://localhost:5173）
pnpm dev:admin

# public-worker を動かす（http://localhost:8787）
pnpm dev:public
```

wrangler の D1・R2 のコマンド（`wrangler d1 execute --local` など）を手で打つときは、`apps/<worker>` で実行し、`--persist-to ../../.wrangler/state` を付けてください。付けないと `apps/<worker>/.wrangler/state` の別の（空の）DB を見ます。

## スクリプト

| コマンド | 内容 |
|---|---|
| `pnpm dev:admin` | 管理画面と admin-worker を一緒に動かす（`@cloudflare/vite-plugin`） |
| `pnpm dev:public` | public-worker を `wrangler dev` で動かす |
| `pnpm db:migrate:local` | ローカルの D1（`.wrangler/state`）にマイグレーションを当てる |
| `pnpm build` | 管理画面をビルドする |
| `pnpm storybook` | 管理画面の Storybook を動かす（http://localhost:6006） |
| `pnpm test` | テストを流す（Node 上のテストと、Workers のランタイム上のテスト） |
| `pnpm typecheck` | 全プロジェクトを型チェックする（tsgo。`--tsc` で tsc を使う） |
| `pnpm check` / `pnpm check:write` | oxfmt と oxlint のチェック／自動修正 |
| `pnpm knip` | 使われていないファイル・export・依存を探す |
| `pnpm verify` | 上のチェックとアーキテクチャの境界チェックをまとめて流す |
| `pnpm db:generate` | Drizzle のマイグレーションを作る |

Git のフック（Lefthook）は、コミットの前に oxfmt と oxlint を、push の前に `pnpm verify` を流します。

## 開発の進め方

実装は AI エージェント（Claude Code など）が進め、設計と重要な方針は人間が決める体制で開発しています。

- 手順とルール: [AGENTS.md](AGENTS.md)
- タスク一覧: [TODO.md](TODO.md)（`pnpm next-task` で次のタスクを表示する）
- 設計判断の記録（ADR）: [docs/decisions/](docs/decisions/)（`pnpm decisions` で判断待ちを一覧する）
