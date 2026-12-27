# kiji

Cloudflare ファーストで、日本語を第一に考えたセルフホスト型のヘッドレス CMS です。microCMS の代わりに、Cloudflare の無料〜少額のプランの中で動かせることを目指しています。管理画面とコンテンツは多言語にも対応する予定です。

> **開発中です。** 今は最小限の機能を作っている段階（TODO.md の Phase 1）で、CMS としてはまだ使えません。進み具合は [TODO.md](TODO.md) を見てください。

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

# 別のターミナルで、public-worker を動かす（http://localhost:8787）
pnpm dev:public
```

2 つは同時に動かせます。管理側で公開した記事は、再起動しなくても、すぐに公開 API から読めます。

wrangler の D1・R2 のコマンド（`wrangler d1 execute --local` など）を手で打つときは、`apps/<worker>` で実行し、`--persist-to ../../.wrangler/state` を付けてください。付けないと `apps/<worker>/.wrangler/state` の別の（空の）DB を見ます。

### 記事を公開して、公開 API で読む

コレクション（記事の入れ物）・フィールド・記事と API キーは、管理画面（http://localhost:5173）で作れます。ここでは、同じことを管理 API で行う手順を書きます。上の 2 つのサーバーを動かしたまま、別のターミナルで順に実行してください。

**1. コレクションを作る**（管理画面で作っても同じです。そのときは、下の `blogs` と `title` を作った名前に読み替えてください）

```bash
curl -X POST http://localhost:5173/api/collections \
  -H 'Content-Type: application/json' \
  -d '{"name":"blogs","label":"ブログ","kind":"list","fields":[{"id":"title","label":"タイトル","type":"text","required":true}]}'
```

**2. API キーを発行する**（管理画面のヘッダーの「API キー」から発行しても同じです）

```bash
curl -X POST http://localhost:5173/api/api-keys \
  -H 'Content-Type: application/json' \
  -d '{"name":"手元の確認用"}'
```

応答の `key`（`kiji_` で始まる文字列）が API キーです。**見られるのはこのときだけ**なので、控えておきます。応答の `id` は、失効させるときに使います。次の `kiji_...` を、応答の `key` に置き換えて実行します。

```bash
API_KEY='kiji_...'
```

**3. 記事を下書きとして作り、公開する**

管理画面では、コレクションの一覧の「コンテンツ」から作れます。API で作るときは、次のようにします。

作る先のコレクションの ID も送ります。手順 1 の応答の `id` です（管理画面で作ったときは、`curl http://localhost:5173/api/collections/blogs` の応答にあります）。次の `...` を置き換えて実行します。

```bash
COLLECTION_ID='...'
curl -X POST http://localhost:5173/api/collections/blogs/contents \
  -H 'Content-Type: application/json' \
  -d '{"collectionId":"'"$COLLECTION_ID"'","slug":"hello","data":{"title":"はじめての記事"}}'
```

次の `...` を、応答の `id` に置き換えて実行します。`version` には、直前の応答にあった `version`（作った直後は 1）を入れます。

```bash
CONTENT_ID='...'
curl -X POST "http://localhost:5173/api/collections/blogs/contents/$CONTENT_ID/publish" \
  -H 'Content-Type: application/json' \
  -d '{"version":1}'
```

**4. 公開 API で読む**

一覧です。`offset`・`limit`・`orders` を付けられます（既定は、公開日時の新しい順に 10 件）。

```bash
curl -H "Authorization: Bearer $API_KEY" 'http://localhost:8787/v1/blogs?limit=5'
```

1 件は、スラッグで引きます。

```bash
curl -H "Authorization: Bearer $API_KEY" http://localhost:8787/v1/blogs/hello
```

うまくいかないとき:

| 応答 | 確かめること |
|---|---|
| 公開 API が 401 | `Authorization` ヘッダーと、キーが失効していないか |
| 公開 API が 404 | コレクションの名前とスラッグ、記事を公開したか（下書きは「ない」扱いになる） |
| 公開 API が 400 | 対応していないクエリや、範囲の外の値を付けていないか（`details.issues` に項目名が入る） |
| 管理 API が 401 | `apps/admin-worker/.dev.vars` があるか（作ったら `pnpm dev:admin` を起動し直す） |
| 500 | `pnpm db:migrate:local` を実行したか |

**5. 後片付け**: キーは、管理画面の「API キー」か、次のコマンドで失効させられます。失効すると、すぐに公開 API で使えなくなります。

```bash
curl -X DELETE http://localhost:5173/api/api-keys/<キーの id>
```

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
