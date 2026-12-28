# kiji_cms アーキテクチャ方針

最終更新: 2026-12-25

Cloudflare ファーストで、日本語を第一に考えた headless CMS を作る（管理画面とコンテンツは多言語にも対応する）。この文書は技術選定と構成の方針をまとめたもの。実装タスクは [TODO.md](../TODO.md) で管理する。

## 目的

- microCMS の代替として、**低コスト（Cloudflare の無料〜少額プラン内）で self-host** できること
- 管理画面・ドキュメントを**日本語を第一に**作ること。そのうえで、管理画面の UI とコンテンツは多言語に対応する
- Payload / SonicJS の弱点を避けること
  - Payload on Workers: Next.js + OpenNext によるバンドル肥大・互換レイヤーの不安定さ、`sharp` 非対応による画像処理の制約、スキーマ変更のたびにデプロイが必要
  - SonicJS: 成熟度・エコシステム・日本語対応の不足
- **スケールを前提にする**: 公開 API はキャッシュ前提で設計し、アクセスが増えても D1 に負荷が集中しないようにする
- **Cloudflare 以外でも動かせるようにする**: Cloudflare を第一にしつつ、AWS・Google Cloud・Docker も正式サポートの目標にする。コアは Cloudflare に依存させない（後述の「移植性」。[ADR 0012](decisions/0012-portability.md)）
- 最初のユーザーは自分のサイト（10tera.dev）。そこで実用できる MVP を先に作り、機能を足していく

## 構成の全体像

管理系と公開 API を **別 Worker・別ホスト名** に分ける。

```
admin.<domain>  ─[Cloudflare Access]─→ admin-worker
                                        ├─ 管理画面 SPA（静的アセット）
                                        └─ /api/*  管理 API（書き込み）
                                                │
                                          D1 / R2（共有）
                                                │
api.<domain>    ────────────────────→ public-worker
                                        └─ /v1/*   公開 API（読み取り専用・キャッシュ）
```

### 分割する理由

- **Access の適用範囲が明確になる**: `admin.<domain>` 全体を 1 つの Access アプリで守れる。単一 Worker でパスごとに保護を分けると、例外設定のミスで管理 API が露出するリスクがある
- **障害の分離**: 管理画面のデプロイで不具合が出ても公開サイト（公開 API）は止まらない
- **キャッシュ・CORS・レート制限を別々に設定できる**
- Worker 自体はリクエスト単位で自動スケールするので、分割はスケーリング目的ではない

## 技術スタック

| 役割 | 採用 | 理由 |
|---|---|---|
| 実行環境 | Cloudflare Workers（静的アセット + Worker） | Pages ではなく Workers に統一 |
| API | Hono | Workers ネイティブ、軽量、ミドルウェアが揃っている |
| バリデーション | Valibot（`@hono/standard-validator`）（[ADR 0001](decisions/0001-valibot.md)） | 管理 API・公開 API の入力検証と管理画面のフォームで同じスキーマを使う。使った分だけバンドルされる |
| 管理画面 | **React の SPA**（Vite + TanStack Router。[ADR 0008](decisions/0008-admin-ui-build.md)） | 管理画面に SSR は不要。静的アセットとして配信する。Next.js + OpenNext をやめる（後述） |
| 管理画面の UI | Tailwind CSS v4 + shadcn/ui、React Compiler（[ADR 0002](decisions/0002-tooling-and-admin-ui-stack.md)）。shadcn/ui の土台は Base UI、トーストは Sonner、アイコンは lucide-react（[ADR 0022](decisions/0022-shadcn-ui-setup.md)）。スタイルは Nova、フォントは OS のフォント（Web フォントを使わない）、テーマの CSS は `shadcn` の `tailwind.css` を読み込む（[ADR 0023](decisions/0023-shadcn-ui-style-and-font.md)）。`cn()` は `cn` パッケージ（[ADR 0024](decisions/0024-cn-package.md)） | AI が扱い慣れていて UI を作る速度が出る。メモ化を手で書かない |
| 開発環境 | `@cloudflare/vite-plugin` | SPA と Worker を workerd 上で一緒に動かせる |
| API とフロントの型共有 | Hono RPC（`hc`） | 公開 API の仕様は `hono-openapi`（Valibot から OpenAPI を出力）で外部に出す |
| ルーティング / データ取得 / フォーム | TanStack Router / TanStack Query / TanStack Form | |
| 一覧の表 | TanStack Table（[ADR 0029](decisions/0029-content-list-table.md)） | |
| テスト | Vitest（workerd 上は `@cloudflare/vitest-plugin`）、Storybook の Vitest 連携（管理画面のコンポーネント）、Playwright（E2E） | `core/domain` は単体テスト、`db` は D1 と libSQL の両方、サービスは API のリクエスト単位のテストで確かめる。ブラウザを使うテストは CI の別のジョブで流す（[ADR 0019](decisions/0019-testing-strategy.md)） |
| 開発ツール | oxlint（type-aware、oxlint-tsgolint。[ADR 0004](decisions/0004-oxlint-type-aware.md)）+ oxfmt、Knip、tsgo（TypeScript ネイティブ版）、Node 26（[ADR 0006](decisions/0006-node-26.md)）、pnpm catalogs（[ADR 0002](decisions/0002-tooling-and-admin-ui-stack.md)） | tsgo への移行が終わるまでは tsc を使う。CSS の lint はしない（[ADR 0003](decisions/0003-css-linting.md)） |
| エディタ | Tiptap | リッチテキストの入力。Tiptap（ProseMirror）の JSON で保存する（[ADR 0021](decisions/0021-rich-text.md)） |
| DB | D1 + Drizzle ORM（SQLite 方言のみ） | 移植先でも libSQL で同じスキーマを使える（better-sqlite3 は `batch` がないので使わない。[ADR 0007](decisions/0007-adapter-interfaces.md)） |
| メディア | R2 | `sharp` には依存しない。リサイズはアップロード前にブラウザで行う |
| 非同期処理 | Cron Triggers（予約公開の通知、Webhook の送信・再送） | **Queues は基本的に使わない**（2026-12-22 に人間が決定）。Webhook は後回しにし、送り方は作るときに決める。**Cloudflare Workflows は使わない**（[ADR 0002](decisions/0002-tooling-and-admin-ui-stack.md)）。Webhook の再送は D1 の送信履歴と Cron で行い、1 回の実行で終わらない長時間の処理は TODO.md の「保留」に積む |

### Next.js をやめる理由

- 管理画面は認証の裏にあり、SEO も初回表示速度も要らない。SPA で十分
- Workers では OpenNext を挟む必要があり、Payload の弱点（バンドルサイズ、更新時の破損）の原因そのもの
- API は外部サイトからも呼ばれる本体なので、Route Handlers / Server Actions ではなく Hono で独立させる

管理画面の中は、機能ごとの縦の切り口（`features/`）を中心に、`app`・`routes` → `features` → `@kiji/core`（ドメイン）・`data`（管理 API の呼び出し）→ `shared` の向きにだけ依存させる。`features` 同士は import しない。純粋な計算と副作用を分け、現在時刻は引数で受け取る（Functional Vertical Slice Architecture を参考にした。[ADR 0017](decisions/0017-frontend-structure.md)）

管理画面は Vite + TanStack Router で作り、TanStack Start は使わない（[ADR 0008](decisions/0008-admin-ui-build.md)）。Start の強みは SSR や Server Functions などサーバー側の機能だが、管理画面には要らないため。Server Functions は公開 API に向かず、管理 API と公開 API が 2 系統になりやすい。API はすべて Hono に置く。

## 移植性（アダプタ方式）

Cloudflare を第一にし、「Cloudflare で一番手軽な CMS」という位置づけは保つ。そのうえで AWS・Google Cloud・Docker も正式サポートの目標にする（作るのは Phase 4。[ADR 0012](decisions/0012-portability.md)）。そのため、**`core` と各 API パッケージは Cloudflare のバインディング（`env.DB`、`env.BUCKET` など）に直接触れない**。環境ごとの差分はアダプタに閉じ込め、Worker のエントリポイントで組み立てて渡す。

```ts
// apps/public-worker
export default {
  fetch: (req, env, ctx) =>
    createPublicApp(createCloudflareAdapters(env, ctx)).fetch(req),
};
```

| インターフェース | Cloudflare アダプタ | Node アダプタ（将来） |
|---|---|---|
| `repositories`（[ADR 0013](decisions/0013-backend-structure.md)。中では Drizzle を使う） | D1 | libSQL（SQLite のファイル・自分で立てた `sqld`・Turso） |
| `Storage` | R2 バインディング | S3 互換（AWS S3・Cloud Storage・R2・MinIO）、ローカルのディスク |
| `ResponseCache` | Cache API | メモリ / Redis |
| `Auth` | Cloudflare Access の JWT 検証（`jose`。[ADR 0009](decisions/0009-access-jwt-verification.md)） | プロキシの JWT の検証（Access・IAP・ALB の OIDC）。前段にプロキシを置けない環境向けに、組み込み認証（パスワード + セッション）をあとで足す |
| `Clock` | 現在時刻 | 現在時刻 |

### 移植性のためのルール

- **DB は SQLite 系に限定する**。Drizzle の SQLite 用と PostgreSQL 用ではスキーマ定義が別物で、維持コストがほぼ 2 倍になるため、PostgreSQL には外部のサービスも含めて対応しない。AWS・Google Cloud では、ディスクを持てる場所（EC2・ECS の EBS、Compute Engine・GKE の Persistent Disk）に `sqld` を立てるか、Turso を使う。共有ファイルシステムの上に SQLite を置く構成は使えない（[ADR 0012](decisions/0012-portability.md)）
- **サービス（application 層）は Drizzle に直接触れない**。domain に置くリポジトリのインターフェースだけを使い、Drizzle は infrastructure 層のリポジトリの実装に閉じ込める。PostgreSQL などに広げる扉を開けておくため
- **ランタイムは Workers 版（`apps/admin-worker`・`apps/public-worker`）と `apps/node-server` の 2 つ**。`node-server` は常駐するサーバーと Lambda の両方の入口を持ち、DB・ストレージ・認証を環境変数で選ぶ。管理画面と API は、どの配置でも同じドメインにそろえる
- **トランザクションは D1 の `batch` 前提で書く**。D1 は対話的トランザクションに対応していないので、これに合わせればどの環境でも動く
- **`Storage` は S3 互換 API の形に揃える**（put / get / delete / 署名付き URL）
- **キャッシュは `Cache-Control` ヘッダーを基本の層にする**。CDN があればどこでも効く。Cache API / Redis はその上の追加の層とする
- **Cron がなくても機能が成り立つようにする**（予約公開の扱いは「データモデルの方針」を参照）
- アダプタごとに同じテストスイートを実行し、挙動の差を検出する。DB は Phase 1 からテスト用の libSQL（メモリ上の DB）でも流す（[ADR 0012](decisions/0012-portability.md)）

## ディレクトリ構成（目標）

```
packages/
├─ core/                ドメイン（モデル・ルール・バリデータの組み立て・リポジトリとアダプタのインターフェース）と
│                       サービス。Drizzle にもバインディングにも依存しない。入口は @kiji/core（ブラウザでも動く）・
│                       @kiji/core/admin・@kiji/core/public
├─ db/                  SQLite 系の DB の実装一式: Drizzle スキーマ・マイグレーション・リポジトリの実装
├─ api-admin/           管理 API（Hono アプリ）。createAdminApp(adapters)
├─ api-public/          公開 API（Hono アプリ）。createPublicApp(adapters)
├─ admin-ui/            管理画面 SPA
├─ adapter-cloudflare/  D1 / R2 / Cache API / Access
└─ adapter-node/        （将来）libSQL / S3 互換 / Redis / プロキシの JWT・組み込み認証
apps/
├─ admin-worker/        管理画面 SPA + api-admin を束ねる Worker
├─ public-worker/       api-public を束ねる Worker
└─ node-server/         （将来）api-admin / api-public を Node（常駐）と Lambda で起動する
```

- 層は domain（`core`）→ application（`core` のサービス）→ infrastructure（`db` のリポジトリ、`adapter-*`）→ presentation（`api-admin`・`api-public` の Hono のルート）。サービスはリポジトリのインターフェースだけを使う（[ADR 0013](decisions/0013-backend-structure.md)）
- リポジトリは集約ごとに作り、複数の書き込みは保存のメソッドの中で `batch` にまとめる。楽観ロックに失敗したら `batch` 全体として何も変えない
- 予想できる失敗（不正な入力・見つからない・競合など）はサービスの戻り値で返し、予想できない障害だけを例外にする
- `api-public` は `@kiji/core/public` だけを使い、公開用のリポジトリは読み取りのメソッドしか持たない
- 管理 API と公開 API が同じ処理を必要とする場合は、`core` のサービスを両方から呼ぶ（権限チェック・バリデーションを重複させない）
- D1 は両 Worker の `wrangler.jsonc` で同じ `database_id` を指定して共有する。マイグレーションは `packages/db` で一元管理する

## データモデルの方針

- **スキーマ（コレクション・フィールド定義）は管理画面で定義し、D1 に JSON で保存する**。microCMS と同様に、スキーマ変更にデプロイを要しない
- **コレクションはリスト形式（複数件）とオブジェクト形式（1 件だけ）の両方に対応する**。オブジェクト形式は、公開 API の `GET /v1/:collection` がその 1 件を直接返す（[ADR 0010](decisions/0010-overview.md)）
- **コンテンツの ID は 2 層に分ける**。内部の ID は UUID で、作ったときに振り、変えない（コンテンツ同士の参照やメディアの使用箇所はこちらでつなぐ）。公開 API はスラッグで引く。スラッグは指定しなければ自動で振り、あとから変えられる（[ADR 0010](decisions/0010-overview.md)）
- **メディアはメディア一覧で管理する**。フィールドから一覧の画像を選べ、使われているメディア（下書きでの使用を含む）は削除できない（`media_usages` の外部キーで DB が禁止する。[ADR 0014](decisions/0014-db-design.md)）。「使用中」と数えるのは、コレクションに今あるフィールドで使っている画像だけ（[ADR 0026](decisions/0026-media-usage-fields.md)）。画像は public-worker の `GET /v1/media/:key` で R2 から返す（API キーは求めず、R2 のキーを推測できないランダムな名前にする。[ADR 0010](decisions/0010-overview.md)）。MVP でアップロードできるのは画像だけ。alt はメディアではなく画像のフィールドに保存し、公開 API はコンテンツと一緒に返す（[ADR 0011](decisions/0011-domain-model.md)）
- **ID は UUID v7**（作った順に並ぶ。[ADR 0014](decisions/0014-db-design.md)）
- **コンテンツは公開中の中身と下書きの中身を別に持つ**。中身はロケールごとに `content_locales` の `draft_data` と `published_data` の 2 つの JSON の列で持ち（[ADR 0018](decisions/0018-i18n-and-timezone.md)）、状態は列の有無で決める（[ADR 0014](decisions/0014-db-design.md)）。公開中のものを編集して保存すると下書きに入り、公開したときに初めて公開 API に出る。必須のチェックは公開するときに行う（[ADR 0011](decisions/0011-domain-model.md)）
- **公開 API が返す内容は、いつでも今のスキーマに沿わせる**。公開中の記事と食い違うスキーマの変更は、保存するときに拒否する（必須のフィールドを足すとき、値のない公開中の記事があれば既定値を決める。既定値は定義に持ち、公開 API が読むときに補う。[ADR 0033](decisions/0033-required-field-default.md)）。フィールドの ID と種類、コレクションの形式は作ったあと変えられない。コレクションの URL に使う名前は変えられる（[ADR 0011](decisions/0011-domain-model.md)）
- **コンテンツ本体は `contents` テーブルの JSON カラムに保存する**。スキーマ変更時に DB マイグレーションが不要になる
  - フィルタ・ソートに使うフィールドだけ、生成カラム + インデックスで高速化する
  - フィールド値を 1 行ずつ持つ EAV 形式（`content_values`）は採用しない。D1 ではフィルタ・ソートのたびに JOIN が増え、公開 API が重くなるため
  - JSON 関数（JSON1）は D1 / libSQL / SQLite で共通なので、移植性も損なわない
- **予約公開は Cron がなくても成り立たせる**。`status = 'scheduled' AND publish_at <= 現在時刻` を公開済みとして扱う条件を `core` に置き、公開 API は常にこの条件で絞り込む。Cron Triggers は「予約時刻を迎えたら Webhook を送り、キャッシュを削除する」補助としてだけ使う
- **日時は UTC で保存する**。形式は ISO 8601 の文字列で、ミリ秒 3 桁・末尾 `Z` に固定する（[ADR 0014](decisions/0014-db-design.md)）。管理画面での表示と入力は、CMS 全体で 1 つ持つタイムゾーンの設定（既定は `Asia/Tokyo`）に合わせて変換する。日付・時刻の扱いには Temporal を使う
- **多言語のコンテンツはロケールごとに持つ**。中身（下書き・公開中・`version`・公開日時）は `content_locales` にロケールごとに持ち、ID とスラッグはロケールで共通にする。MVP は既定のロケールの 1 行だけを使う。使えるロケール・既定のロケール・タイムゾーン・画像 1 枚の上限は `settings` テーブルに持つ（[ADR 0018](decisions/0018-i18n-and-timezone.md)、[ADR 0034](decisions/0034-upload-limit-setting.md)）
- **日付だけの値と日時は、フィールドの種類を分ける**。「日付」はタイムゾーンを持たない日付の文字列（`PlainDate`）、「日時」は UTC で保存する（[ADR 0018](decisions/0018-i18n-and-timezone.md)）
- TypeScript の型はスキーマ定義から CLI で生成する
- 同時編集の衝突は、連番の `version` による楽観ロックで防ぐ。保存のときは「読んだときの版 + 1」を書き込み、版が「元の版 + 1」にならなければトリガーがエラーにして、`batch` 全体を取り消す（[ADR 0014](decisions/0014-db-design.md)）
- 変更履歴は保存ごとにスナップショットを `content_histories` に記録する

## 認証・セキュリティ

### 管理系（admin-worker）

- **Cloudflare Access で `admin.<domain>` 全体を保護する**。シークレットキー認証は採用しない
- 認証は `Auth` アダプタ越しに行い、管理 API は「リクエストから編集者を特定する」インターフェースだけに依存する。Node 版では組み込み認証のアダプタに差し替える
- `Auth` は認証の結果（`AuthIdentity { authId, email }`。`authId` は JWT の `sub`）を返す。管理 API の認証のミドルウェアが、リクエストのたびに `auth_id` で `editors` を引き、いなければ登録し（MVP の役割は管理者）、メールアドレスが変わっていれば更新する。ルートには DB の編集者（`Editor`。`id` は UUID v7 で、作成者・更新者の列が参照する）が渡る（[ADR 0025](decisions/0025-editor-registration.md)。ADR 0007 の `Auth` の形を置き換えた）
- **Access 以外の入口を塞ぐ**: `workers_dev: false`、`preview_urls: false` を設定し、カスタムドメインからしか到達できないようにする
- Worker 側でも `Cf-Access-Jwt-Assertion` の JWT を検証する（設定ミスへの多層防御、編集者の記録）。検証には `jose` を使う。ローカル開発（`wrangler dev`）では、環境変数 `KIJI_DEV_AUTH=1` が指定され、かつホスト名が `localhost`・`127.0.0.1` のときだけ、決まった編集者を返す開発用の `Auth` を使う（[ADR 0009](decisions/0009-access-jwt-verification.md)）
- 権限チェックは Worker 側で行う。画面でボタンを隠すだけにしない
- 管理画面は CMS の設定（タイムゾーンと、画像 1 枚の上限）を `GET /api/settings` で読み、`PATCH /api/settings` に変える項目だけを送って変える。権限は、読むのが `settings:read`、変えるのが `settings:update`（[ADR 0032](decisions/0032-read-settings.md)、[ADR 0034](decisions/0034-upload-limit-setting.md)）。タイムゾーンの変更は Phase 2 で足す
- 管理画面の画像は、公開 API ではなく管理 API（`GET /api/media/:id/file`）から読む。ブラウザにはキャッシュさせない（[ADR 0028](decisions/0028-admin-media-url.md)）
- 役割は決まった 3 つ（管理者・編集者・閲覧者）にし、使い分けは Phase 3 で始める。MVP から `editors.role`（全員が管理者）と、サービスが必ず呼ぶ判定の関数 `can()` を持っておく（[ADR 0020](decisions/0020-permissions.md)）

### 公開系（public-worker）

- API キーは読み取り専用とし、DB にはハッシュで保存する。失効できるようにする。キーは `Authorization: Bearer` で受け取り、`kiji_` で始まるランダムな文字列の SHA-256 を保存する（[ADR 0016](decisions/0016-public-api.md)）
- CORS は MVP では許可しない（サイトのサーバー側からだけ呼ぶ）。キーがブラウザの JavaScript に入るのを避けるため。許可するオリジンの設定は Phase 2 で足す（[ADR 0016](decisions/0016-public-api.md)）
- レスポンスは microCMS に近い形にする（1 件はフィールドを一番上の階層に並べ、一覧は `{ contents, totalCount, offset, limit }`）。エラーは管理 API と同じ形、日時は UTC の ISO 8601。`media` はコレクション名の予約語にする（[ADR 0016](decisions/0016-public-api.md)）
- **公開 API は `published` のコンテンツだけを返す**。プレビュー用は別トークンで発行する
- D1 バインディングには読み取り専用の設定がないため、公開 Worker で書き込まないことはコードで担保する
- 公開 API には WAF / Rate Limiting を設定する

### 共通

- 入力はスキーマに沿って Worker 側で Valibot により検証する
- リッチテキストは Tiptap の JSON で保存し、決まった要素だけでできているかを保存のときに検証する。公開 API は、その JSON から決まった要素だけで HTML を組み立てて返す（`?richText=json` で JSON も返せる）。生の HTML は受け付けない（[ADR 0021](decisions/0021-rich-text.md)）
- アップロードはサイズとファイル種別を Worker で検証する。SVG はスクリプトを埋め込めるので拒否または無害化する
- 管理 API の CORS は自オリジンのみ許可する
- 管理 API は REST と JSON。エラーは `{ error: { code, message, details } }` の形で返し、管理画面は `code` から i18n で文言を出す。401 を受けたら管理画面はページを読み込み直して Access のログインに戻す（[ADR 0015](decisions/0015-admin-api.md)）。ただし、記事の作成・保存・公開・非公開・削除・スラッグの変更と、編集画面で画像を選ぶとき（一覧の取得とアップロード）は読み込み直さず、入力を残して、ログインし直すよう案内する（[ADR 0030](decisions/0030-unauthenticated-on-save.md)）
- 画像のアップロードは、1 枚につき 1 回、管理 API を通して送る（Worker が検証して R2 のバインディングで保存する）。署名付き URL は MVP では使わない（[ADR 0015](decisions/0015-admin-api.md)）。1 枚の上限は既定で 10 MB とし、設定で 1〜50 MB の範囲で変えられる。Worker が受け取れる本文の大きさ（Free・Pro のドメインで 100 MB）に収めるため、50 MB を最大にする（[ADR 0034](decisions/0034-upload-limit-setting.md)）
- シークレットは Worker の環境変数に置き、管理画面の JS には含めない

## スケーリングの方針

ボトルネックは Worker ではなく D1（書き込みが単一プライマリ、DB サイズ上限）。対策は次の順で行う。

管理画面のトラフィックは編集者の数だけで小さい。負荷が集中するのは公開 API なので、スケール対策はそこに集中させる。管理画面は静的アセットとして配信し、Worker を起動させない。

1. 公開 API のキャッシュ。`Cache-Control` を基本に、Cache API でエッジにキャッシュする。公開・更新・削除の時点で該当するキャッシュを削除する
2. D1 の読み取りレプリカ
3. 必要になれば、公開時にコンテンツを JSON として KV / R2 に書き出し、public-worker からは D1 を外す。公開 API から下書きや書き込みに物理的に届かなくなるが、柔軟なクエリは難しくなる

## 公開サイトへの反映

- 静的サイト（SSG）の場合: 保存・公開時に Webhook でビルドを起動する（Webhook は Phase 2 以降に後回し）
- SSR / 実行時取得の場合: 即時反映。キャッシュの削除で対応する

## 日本語対応・多言語対応

- 管理画面の UI は日本語を既定として作る。文言は i18n 化し、英語などに切り替えられるようにする。ライブラリは使わず、機能ごとの `messages.ts` に `{ ja, en }` を書き、キーがそろっているかを型でチェックする（[ADR 0018](decisions/0018-i18n-and-timezone.md)）
- コンテンツはロケールごとに入稿・公開でき、公開 API で `?locale=` を指定して取得できるようにする。翻訳がないときはフォールバックしない（[ADR 0018](decisions/0018-i18n-and-timezone.md)）
- 全文検索は D1（SQLite FTS5）の標準トークナイザが日本語に向かないため、bigram で分割してインデックスする、または Pagefind などを別途使う

## 現状からの移行

現在のリポジトリは Next.js テンプレートをもとにしており、上記の方針とは差がある。移行の作業は [TODO.md](../TODO.md) の「Phase 0: 基盤の作り直し」で管理する。

## MVP の範囲

1. スキーマを管理画面で定義する（コレクション・フィールド。リスト形式とオブジェクト形式）
2. コンテンツの CRUD（下書き / 公開。スラッグで引ける）
3. 公開 API（API キー認証、`published` のみ返す）
4. R2 へのメディアアップロードと、メディア一覧（画像は public-worker から配信する）

役割・流れ・画面と API の一覧の大枠は [ADR 0010](decisions/0010-overview.md) にまとめてある。

保存・公開時の Webhook（SSG の再ビルドなど）は MVP に含めず、Phase 2 以降に後回しにする（2026-12-22 に人間が決定）。

まず「スキーマを 1 つ定義 → 入稿 → 公開 API で取得 → 10tera.dev に表示」を 1 本通してから、リッチテキスト・プレビュー・変更履歴・予約公開・型生成・検索を足していく。タスクの詳細は TODO.md の「Phase 1」以降を参照。

## 決定済み事項

- コンテンツは JSON カラムに保存する（EAV 形式は採用しない）
- DB は SQLite 系に限定する（PostgreSQL は外部のサービスも含めて対応しない。[ADR 0012](decisions/0012-portability.md)）
- Cloudflare を第一にしつつ、AWS・Google Cloud・Docker も正式サポートの目標にする（作るのは Phase 4）。コアはアダプタ方式で Cloudflare に依存させない（2026-12-24 に人間が決定。[ADR 0012](decisions/0012-portability.md)）
- 管理画面は SPA にする（Server Functions は使わない）。Vite + TanStack Router で作り、ビルドの出力（静的ファイル）を `admin-worker` の Workers Static Assets で配信する。`/api/*` だけを `api-admin` に回す（[ADR 0008](decisions/0008-admin-ui-build.md)）
- バリデーションは Valibot を使う（[ADR 0001](decisions/0001-valibot.md)）
- Cloudflare Workflows は使わない。開発ツールと管理画面の UI の構成は [ADR 0002](decisions/0002-tooling-and-admin-ui-stack.md) のとおり
- CSS の lint はしない（Tailwind 前提で手書きの CSS が少ないため。`*.css` が 300 行を超えたら見直す。[ADR 0003](decisions/0003-css-linting.md)）
- shadcn/ui の土台は Base UI、トーストは Sonner、アイコンは lucide-react。管理画面は今はライトだけ（ダークモード用の色の変数は残し、切り替えは後で入れる）。コンポーネントは `src/shared/ui` に置く（[ADR 0022](decisions/0022-shadcn-ui-setup.md)。2026-12-25 に人間が決定）
- shadcn/ui のスタイルは Nova。管理画面は Web フォントを使わず、日本語のフォントを含む OS のフォントで表示する。shadcn/ui のテーマの CSS は、`shadcn` を devDependencies に入れて `@import "shadcn/tailwind.css"` で読み込む（[ADR 0023](decisions/0023-shadcn-ui-style-and-font.md)。2026-12-25 に人間が決定）
- クラス名をまとめる `cn()` は `cn` パッケージを使う（`clsx` と `tailwind-merge` は使わない。[ADR 0024](decisions/0024-cn-package.md)。2026-12-25 に人間が決定）
- `Auth` アダプタは認証の結果を `AuthIdentity { authId, email }` で返し、`Editor` は DB の編集者を指す。編集者の登録は管理 API の認証のミドルウェアで、リクエストのたびに行う（[ADR 0025](decisions/0025-editor-registration.md)。2026-12-26 に人間が決定）
- oxlint は型情報を使うルールも有効にする（`oxlint-tsgolint` を使い、常に `--type-aware` で実行する。[ADR 0004](decisions/0004-oxlint-type-aware.md)）
- コンテンツと管理画面の UI を多言語に対応させる。既定の言語は日本語（2026-12-22 に人間が決定）
- 日付・時刻は Temporal で扱い、DB には UTC で保存する。タイムゾーンは CMS 全体で 1 つ設定する（既定は `Asia/Tokyo`。2026-12-22 に人間が決定）
- Temporal は、サーバー側（Workers は `compatibility_date` 2026-12-01 以降、Node 26）ではネイティブのものだけを使う。管理画面では、ネイティブの Temporal がないブラウザ（iOS Safari など）でだけ `temporal-polyfill` を読み込む（[ADR 0005](decisions/0005-temporal-polyfill.md)）
- 開発と CI の Node は 26 LTS（[ADR 0006](decisions/0006-node-26.md)。[ADR 0002](decisions/0002-tooling-and-admin-ui-stack.md) の Node 24 を置き換え）
- Queues は基本的に使わない。アダプタにも `Queue` を持たない。Webhook は MVP から外して後回しにする（2026-12-22 に人間が決定）
- アダプタ（Database / Storage / ResponseCache / Auth / Clock）は `Adapters` にまとめ、リクエストごとに組み立てて `createAdminApp`・`createPublicApp` に渡す。`Database` は Drizzle の非同期 SQLite をそのまま渡し、複数の書き込みは `batch` でまとめる（対話的トランザクションは使わない）（[ADR 0007](decisions/0007-adapter-interfaces.md)）。`Database` を渡す部分は、リポジトリの束（`repositories`）を渡す形に置き換えた。Drizzle は `db` パッケージの中でだけ使う（[ADR 0013](decisions/0013-backend-structure.md)）

## 未決事項

- ライセンス
