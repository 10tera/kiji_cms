# kiji TODO

方針は [docs/architecture.md](docs/architecture.md) を参照。

- **Cloudflare ファースト**: 正式サポートは Cloudflare のみ。Node（Docker）は需要が見えてから 2 番目のターゲットにする
- **移植できる設計**: `core` は Cloudflare のバインディングに直接触れない。環境差分はアダプタに閉じ込める
- **スケール前提**: 管理系（admin-worker）と公開 API（public-worker）を分け、公開 API はキャッシュ前提で設計する
- **DB は SQLite 系に限定**: D1 / libSQL（Turso）。PostgreSQL は当面対応しない（better-sqlite3 は `batch` がないので使わない。ADR 0007）

---

## Phase 0: 基盤の作り直し

### AI 自律開発の基盤

- [x] AGENTS.md / CLAUDE.md（自律開発ループ・判断ルール・不変条件）
- [x] `scripts/verify.sh`・`scripts/next-task.sh`・`scripts/check-boundaries.sh`・`scripts/typecheck.sh`
- [x] ADR の置き場所（`docs/decisions/`）
- [x] CI（`.github/workflows/ci.yml` で `scripts/verify.sh` を実行）
- [x] `.claude/settings.json`（権限の許可・確認・拒否リストと自動整形フック。人間が承認済み）
- [x] 設計・重要方針は人間が決める運用（ADR の「提案」→ 人間が `/decide` で承認、`pnpm decisions` で判断待ちを一覧）
- [x] テスト基盤: Vitest を導入し、`package.json` に `test` スクリプトを追加する（`scripts/verify.sh` が自動で実行する）
- [x] git worktree で並列に開発できるようにする（`orca.yaml` の setup で依存・`.dev.vars`・ローカルの D1 を準備し、E2E のポートを worktree ごとに分ける）
- [x] コミット・push・PR・マージを、CI が通れば自動で進める（人間が決定済み: 2026-12-26。重要な判断は人間に聞く。マージは CI の成功を確かめる `scripts/merge-pr.sh` で行う）

### 開発ツール: Biome から oxc 系への移行（人間が決定済み: 2026-12-21）

- [x] oxlint を導入し、`biome.json` の lint 設定（recommended + `noUnusedVariables` / `noUnusedImports` / `noUnusedFunctionParameters`）を `.oxlintrc.json` に移す
- [x] Biome の recommended の全ルールと oxlint のルールを突き合わせ、抜けているものを `.oxlintrc.json` に追加する（結果は [docs/tooling/biome-to-oxlint.md](docs/tooling/biome-to-oxlint.md)）
- [x] Biome を外すと CSS の lint（Biome の CSS ルール 24 件）がなくなる。CSS をどう検査するかを決める（人間が決定済み: 2026-12-22、[ADR 0003](docs/decisions/0003-css-linting.md)。CSS の lint はしない）
  > 見直しの条件: リポジトリの `*.css` の合計が 300 行を超えたら、ADR 0003 を見直す（`/adr` で新しい提案を書く）
- [x] 型情報を使うルール（oxlint の type-aware linting）を有効にできるか確認し、使えるなら有効にする（型情報が必要な `typescript/prefer-optional-chain`・`typescript/consistent-type-exports`・`typescript/dot-notation` もここで有効にする。[docs/tooling/biome-to-oxlint.md](docs/tooling/biome-to-oxlint.md) の「保留」を参照）
  > 人間が決定済み: 2026-12-22、[ADR 0004](docs/decisions/0004-oxlint-type-aware.md)（oxlint-tsgolint を追加し、既定の型情報のルールと保留の 3 ルールを使う）
- [x] oxfmt を導入し、Biome のフォーマット設定（スペース 2、ダブルクォート、セミコロンあり、import の並べ替え）を再現する（結果は [docs/tooling/biome-to-oxfmt.md](docs/tooling/biome-to-oxfmt.md)。`{ }` の中の名前の並べ替えは oxlint の `sort-imports` で行う）
- [x] 既存コードを oxfmt で整形し直す（整形だけのコミットに分ける）
- [x] `scripts/verify.sh`・`scripts/hooks/format-file.sh`・`lefthook.yml`・package.json の scripts（`lint` / `format` / `check`）を oxlint + oxfmt に切り替える
- [x] `.vscode/extensions.json`・`.vscode/settings.json` を oxc の拡張機能に切り替える
- [x] AGENTS.md の「コーディング規約」「コマンド」と CLAUDE.md の自動整形フックの説明（Biome と書いてある）を更新する（人間が管理するファイルなので、変更内容を人間に確認してもらう）
- [x] `@biomejs/biome` と `biome.json` を削除する

### 開発ツール: 基盤の刷新（人間が決定済み: 2026-12-21、[ADR 0002](docs/decisions/0002-tooling-and-admin-ui-stack.md)）

- [x] Node 24 LTS に上げる（`mise.toml`、package.json の `engines`、CI）（CI は `jdx/mise-action` が `mise.toml` を読むので変更なし）
- [x] Node 26 LTS に上げる（Temporal を既定で使えるため。[ADR 0006](docs/decisions/0006-node-26.md)、人間が決定済み: 2026-12-22）
- [x] pnpm catalogs で依存のバージョンを一元管理する（`pnpm-workspace.yaml` の `catalog:`。workspace 化と同時に行う。`oxlint` と `oxlint-tsgolint` は同時に上げる必要があるので、同じ catalog にまとめる。[ADR 0004](docs/decisions/0004-oxlint-type-aware.md)）
- [x] 共通の `tsconfig.base.json` を作り、`strict` に加えて `verbatimModuleSyntax`・`erasableSyntaxOnly`・`noUncheckedIndexedAccess` を有効にする。各パッケージはこれを継承する
  > メモ: `frontend/tsconfig.json` は `extends` を使うので、Next.js による tsconfig の自動補完は効かない（Next を上げて必要な設定が変わったら手で直す。frontend は削除予定）
- [x] 型チェックを TypeScript ネイティブ版（tsgo、`@typescript/native-preview`）に切り替える。`scripts/typecheck.sh` を更新し、問題があれば `tsc` に戻せるようにしておく
- [x] Knip を導入し、未使用のファイル・export・依存の検出を `scripts/verify.sh` に組み込む

### バリデーション: Zod から Valibot へ（人間が決定済み: 2026-12-21、[ADR 0001](docs/decisions/0001-valibot.md)）

- [x] `zod`・`@hono/zod-validator` を外し、`valibot`・`@hono/standard-validator` に置き換える（サンプルのルートも移行）
- [x] AGENTS.md・docs/architecture.md・レビュー用エージェントの記述を Valibot に更新する

### 日付・時刻: Temporal（人間が決定済み: 2026-12-22）

- [x] Workers のランタイムと管理画面の対象ブラウザで、Temporal がネイティブに使えるかを確認する。足りなければ polyfill を入れる（新しい依存の追加なので、候補（`temporal-polyfill`・`@js-temporal/polyfill` など）を ADR で提案する）
  > 人間が決定済み: 2026-12-22、[ADR 0005](docs/decisions/0005-temporal-polyfill.md)（サーバー側はネイティブ。管理画面だけ `temporal-polyfill` を、Temporal がないときに読み込む）
  > 確認結果: Workers は `compatibility_date` を 2026-12-01 以降にすればネイティブで使える（wrangler を上げる必要がある）。Node 26 は使える。iOS Safari は使えない
- [x] wrangler（catalog）を、`temporal` 互換性フラグに対応した版に上げる（4.176.2、workerd 2026-12-17。`compatibility_date` 2026-12-01 で Temporal が動くことを `wrangler dev` で確認した。`apps/*` の `compatibility_date` は下の「リポジトリ構成」で `wrangler.jsonc` を作るときに設定する）（[ADR 0005](docs/decisions/0005-temporal-polyfill.md)）
- [x] Temporal の型を使えるようにする（tsgo には `lib.esnext.temporal.d.ts` があるので、tsconfig の `lib` に `esnext.temporal` を足す。TypeScript 5.9 の tsc にはこの lib がないので、`pnpm typecheck --tsc` で戻したときの扱いも決める）。Temporal を使うコードを書き始める前に行う
  > 対応: `tsconfig.base.json` の `lib` に `esnext.temporal`・`esnext.date` を足した。tsc に戻せるように `typescript` を 6.0.3 に上げた（6.0 から Temporal の型がある）。Storybook 10.3（削除予定の Next.js 版）は peer に TypeScript 5 を指定しているので、pnpm が警告を出す（Storybook 11 に入れ直して解消した）
- [x] 日付・時刻の扱いを Temporal に統一する方針（`Date` は外部との境界での変換だけに使う）を AGENTS.md のコーディング規約に追記する（人間が管理するファイルなので、変更内容を人間に確認してもらう）

### Cloudflare アダプタ（`packages/adapter-cloudflare`）

`apps/*` の Worker はリクエストごとにアダプタを組み立てるので、Worker より先に作る。

- [x] D1 → `Database`（D1 版の Drizzle が `@kiji/core` の `Database` を満たすことを、`satisfies Database` などの型のテストで確かめる。drizzle-orm を上げたときに壊れても気づけるように）
  > 注意: `drizzle-orm` は optional peer の `@cloudflare/workers-types` の版ごとに別々に入ることがある（`packages/db` では今 v5 に解決されている）。2 つ入るとスキーマの型が合わなくなるので、作ったら lockfile の `drizzle-orm@0.45.2(...)` が 1 つにまとまっているかを確かめる
  > 対応: `packages/adapter-cloudflare` を作り、`createD1Database(d1)` を足した。戻り値の型を `Database` にして、型が合わなくなったら型チェックで気づけるようにした。`batch` が D1 の `batch` 1 回にまとまることを、偽物の D1 で確かめるテストを書いた。drizzle-orm が 1 つにまとまるように、catalog の `@cloudflare/workers-types` を v5（wrangler が入れる版）に上げた
  > 注意: drizzle-orm 0.45.2 の D1 版では、`` db.run(sql`...`) `` のような生の SQL に値を埋め込んだものを `batch` に渡すと落ちる（`stmt` がないため）。`batch` にはクエリビルダー（`db.update()` など）を渡す
- [x] R2 バインディング → `Storage`
  > 対応: `createR2Storage(bucket)` を足した。Content-Type は R2 の `httpMetadata` に保存し、付いていないオブジェクトは `application/octet-stream` として返す。R2 の `put` は長さの分からない ReadableStream を拒否するので、そのことをコメントに書いた（メディアのアップロード API を作るときに、リクエストの body をそのまま渡せるか確かめる）
- [x] 何もしない `ResponseCache`（キャッシュしない実装）。キャッシュは後回しにしたので、それまで Worker はこれを `Adapters` に渡す（下の Phase 2「公開 API のスケール対策」）
  > 対応: どの環境でも同じなので、`packages/core/src/infrastructure/` に `noOpResponseCache` として置いた
- [x] `Clock` の実装（`Temporal.Now.instant()` を返す。Cloudflare 固有ではないので、置き場所（`core` か `adapter-cloudflare` か）は実装時に決める）
  > 対応: Workers も Node 26 もネイティブの Temporal を持つので、`packages/core/src/infrastructure/` に `systemClock` として置いた
- [x] Cloudflare Access → `Auth`（`jose` で検証する。人間が決定済み: 2026-12-23、[ADR 0009](docs/decisions/0009-access-jwt-verification.md)）
  > 対応: `createAccessAuth({ teamDomain, audience })` を足した。`Cf-Access-Jwt-Assertion` の JWT を RS256 に限って検証し、`iss`・`aud`・期限（`exp` は必須）を確かめて `sub` と `email` を返す。公開鍵（JWKS）は isolate の中で使い回す。JWT そのものが不正なときは `null`（401）、certs が取れないなどの障害は投げる（500。401 に見えて障害に気づけなくなるのを避けるため）。チームのドメインは `https://` で始まらなければ作るときに投げる。チームのドメインと AUD タグは、`apps/admin-worker` の `wrangler.jsonc` の `vars` から渡す
- [x] ローカル開発用の `Auth`（決まった編集者を返す。`apps/admin-worker` は `KIJI_DEV_AUTH=1` かつホスト名が `localhost`・`127.0.0.1` のときだけ使う。[ADR 0009](docs/decisions/0009-access-jwt-verification.md)）
  > 対応: `adapter-cloudflare` に `withLocalDevAuth(fallback, devAuthFlag)` を置いた。ローカル開発の条件（`KIJI_DEV_AUTH` が `"1"` かつホスト名が `localhost`・`127.0.0.1`）を満たすときだけ決まった編集者（`dev@localhost`）を返し、それ以外は本番の `Auth`（`fallback`）に任せる。素通りする `Auth` を単体で公開すると判定を通さずに渡せてしまうので、判定と組み合わせた形だけを公開した。判定と組み合わせをテストで固定するために、ADR 0009 の「影響」にある `apps/admin-worker` ではなく、こちらに置いた

### リポジトリ構成

- [x] pnpm workspace 化（`packages/*`, `apps/*`）
- [x] `packages/core`: ドメインロジック。`backend/src` の層構造（domain / application / infrastructure / presentation）を引き継ぐ
  > 対応: `package.json` と、層の置き場所を書いた README だけを作った。`src/` と `tsconfig.json` は、最初の中身（下の「アダプタのインターフェース」）を足すときに作る（中身のないソースファイルは oxlint の `no-empty-file` に引っかかるため）
- [x] `packages/db`: Drizzle スキーマ・マイグレーション（SQLite 方言のみ）
  > 対応: `db/schema.ts` と `drizzle.config.ts` を `packages/db` に移した。マイグレーションの出力先は `packages/db/migrations`（ルートの `wrangler.toml` の `migrations_dir` も合わせた）。D1 用の `createDb`（`db/index.ts`、どこからも使われていなかった）は Cloudflare 固有なので消した。D1 から Drizzle を作る処理は「Cloudflare アダプタ」の `D1 → Database` で作る
- [x] `packages/api-admin`: 管理 API（Hono）。`createAdminApp(adapters)` の形でアダプタを受け取る
  > 対応: `createAdminApp(adapters)` と、全ルートで `Auth` アダプタから編集者を特定するミドルウェアだけを作った（特定できなければ 401）。エンドポイントは Phase 1 のスキーマ管理・コンテンツ管理で足す。エラーのレスポンスの形（本文の JSON）は、管理 API の設計と一緒に ADR で決める
- [x] `packages/api-public`: 公開 API（Hono）。`createPublicApp(adapters)` の形でアダプタを受け取る
  > 対応: `createPublicApp(adapters)` で `/v1` 以下のアプリを作り、読み取り専用を守るために GET・HEAD・OPTIONS 以外を 405 にした。API キーの検証は、API キーのテーブルと受け取り方を決めてから足す（Phase 1「公開 API」）
- [x] `packages/admin-ui`: 管理画面 SPA（Vite + TanStack Router + TanStack Query + TanStack Form）（人間が決定済み: 2026-12-23、[ADR 0008](docs/decisions/0008-admin-ui-build.md)）
  > 対応: Vite（`@vitejs/plugin-react`）と TanStack Router のファイルベースのルーティング（`@tanstack/router-plugin`）で土台を作った。`QueryClient` はルーターのコンテキストに渡す。ルートは仮のダッシュボード（`/`）と、ルートの `notFoundComponent` だけ。`routeTree.gen.ts` はコミットする（型チェックとテストがプラグインを通らないため）。TanStack Form・React Compiler・Tailwind CSS・`temporal-polyfill` は、「管理画面の基盤」のそれぞれのタスクで入れる
- [x] `apps/admin-worker`: 管理画面 SPA（静的アセット）と api-admin を束ねる Worker（`admin-ui` のビルド出力を Workers Static Assets で配信し（`not_found_handling: "single-page-application"`）、`/api/*` だけを `run_worker_first` で `createAdminApp` に回す。[ADR 0008](docs/decisions/0008-admin-ui-build.md)）
  > 認証: `Auth` は `withLocalDevAuth(createAccessAuth({ teamDomain, audience }), env.KIJI_DEV_AUTH)` で作る（`createAccessAuth` を直接渡さない。[ADR 0009](docs/decisions/0009-access-jwt-verification.md)）。チームのドメインと AUD タグは `wrangler.jsonc` の `vars` に置く。`KIJI_DEV_AUTH=1` は `.dev.vars` にだけ置き、`wrangler.jsonc` には書かない。`wrangler dev` で `request.url` のホスト名が `localhost` になり、ローカル用の `Auth` が実際に効くことを確かめる（`routes` などを設定すると、`wrangler dev` がホスト名を書き換えるおそれがある。効かなくても判定は緩めず、`--local-upstream` などで合わせる）
  > 対応: `apps/admin-worker` に `wrangler.jsonc`（アセット、D1・R2 のバインディング、Access の `vars`、`workers_dev: false`・`preview_urls: false`）と、リクエストごとにアダプタを組み立てて `createAdminApp` に渡すエントリポイントを作った。`compatibility_date` は 2026-12-01。D1 の `database_id` と Access の値は仮の値のまま（人間が作ってから置き換える）。配線（JWT がなければ 401、ローカル開発の条件なら通る、本番のホスト名なら `KIJI_DEV_AUTH=1` でも 401）は Node 上のテストで確かめた。`wrangler dev` で Worker が起動することは確かめた。ローカル用の `Auth` が workerd 上で実際に効くかは、下のサブタスクに切り出した
  - [x] ローカル用の `Auth` が workerd 上で実際に効くことを確かめる（`/api/x` が 401 ではなく 404（認証を通り、まだエンドポイントがない）になればよい）
    > 対応: 2026-12-24 に人間が確かめた。(1) `apps/admin-worker/.dev.vars` に `KIJI_DEV_AUTH=1` を書いて `pnpm --filter @kiji/admin-worker dev`（Vite + `@cloudflare/vite-plugin`）で起動し、`http://localhost:5173/api/x` が 404。(2) 同じ `.dev.vars` で `pnpm --filter @kiji/admin-worker dev:wrangler`（`wrangler dev`）で起動し、`http://localhost:8787/api/x` が 404。どちらの構成でも、`request.url` のホスト名は `localhost` のまま Worker に届く。`.dev.vars` がなく `KIJI_DEV_AUTH` が設定されていないときは 401 になることも確かめた
    > 追記: 雛形の `apps/admin-worker/.dev.vars.example` を置いた。ローカル開発を始めるときは `.dev.vars` にコピーする
    > 注意: `--var` で渡すときは `pnpm --filter @kiji/admin-worker dev:wrangler --var KIJI_DEV_AUTH:1` のように `--` を付けない。pnpm は `--` をそのままスクリプトに渡すので、`wrangler dev -- --var ...` になり、wrangler が `--var` を読まない
  - [x] 開発環境: architecture.md の「開発環境」のとおり、`@cloudflare/vite-plugin` で管理画面 SPA（Vite の開発サーバー）と admin-worker を一緒に動かす（この構成でローカル用の `Auth` が効くかの確認は、上の未完了のサブタスクに移した）
    > 対応: `apps/admin-worker/vite.config.ts` で `packages/admin-ui` の Vite の設定を読み込み、`@cloudflare/vite-plugin` を足した（`pnpm --filter @kiji/admin-worker dev`）。Cloudflare のプラグインを `packages/admin-ui` に入れないのは、Cloudflare 固有のものを `apps` と `adapter-cloudflare` に閉じ込めるため。本番のビルドは今までどおり `packages/admin-ui` の `vite build`（静的ファイルだけ。ADR 0008）で、この設定は使わない。`packages/admin-ui` の設定のパスは、作業ディレクトリが変わっても動くように絶対パスにした。この設定で `vite build` すると Worker のバンドルが静的アセットに紛れ込むので、ビルドでは例外を投げる。`vite.config.ts` は `tsconfig.node.json` で型チェックする（`scripts/typecheck.sh` が `tsconfig.node.json` も確かめるようにした）。起動してエラーが出ないことは確かめた
- [x] `apps/public-worker`: api-public を束ねる Worker
  > 対応: `apps/public-worker`（`kiji-public`）を作った。admin-worker と同じ D1・R2 を読み、`workers_dev`・`preview_urls` は閉じた。`auth` には誰も認証しない `noEditorAuth`（core に追加）を、`storage` には書き込みを拒む `readOnlyStorage`（core に追加）で包んだ R2 を、`cache` には `noOpResponseCache` を渡す。Node 上のテスト（GET は api-public に届き、POST は 405）を足し、`wrangler dev` で起動することも確かめた
- [x] Worker ごとに `wrangler.jsonc` を用意し、ルートの `wrangler.toml`（Pages 形式）を廃止する。`compatibility_date` は 2026-12-01 以降にする（Temporal を使うため。[ADR 0005](docs/decisions/0005-temporal-polyfill.md)）
  > 対応: `apps/admin-worker`・`apps/public-worker` の `wrangler.jsonc`（`compatibility_date` は 2026-12-01）は、それぞれの Worker のタスクで作った。ここではルートの `wrangler.toml` を消し、それを読んで `worker-configuration.d.ts` を作り直すだけだった `cf:types` を package.json から外した。`apps/*` は `@cloudflare/workers-types` と手書きの `Env` を使うので、生成した型は要らない。`backend/`（`@cloudflare/vite-plugin`）と `frontend/`（OpenNext）はルートの設定を前提にしていたので、`backend:*`・`cf:*` は動かない見込み（確かめてはいない）。どちらも下の「現行コードの整理」で消す
- [x] Workers 上で動かすテスト用に `@cloudflare/vitest-pool-workers` を導入し、`vitest.config.ts` に別プロジェクトとして追加する（アダプタと Worker のテスト用。`apps/*` の Worker と `wrangler.jsonc` ができてから着手する）
  > 対応: `@cloudflare/vitest-pool-workers` は `@cloudflare/vitest-plugin` に名前が変わっていた（旧名は Vitest 4 までで更新が止まり、npm で非推奨になっている。Vitest 5 に対応するのは新しい名前のほう）ので、`@cloudflare/vitest-plugin` を入れた。`vitest.config.ts` を `vitest.config.mts` にし（ルートの package.json が ESM ではなく、ESM 専用のプラグインを読み込めないため）、`projects` で Node 上のテストと、`apps/admin-worker`・`apps/public-worker` を workerd で動かすプロジェクトに分けた。workerd で動かすテストはファイル名を `*.workerd.test.ts` にする。各 Worker の `wrangler.jsonc` の設定のまま動かし、エントリポイントの配線と、Temporal がネイティブで使えること（ADR 0005）を確かめた。admin-worker のプロジェクトでは `KIJI_DEV_AUTH` を設定で決めている（`.dev.vars` に書いた `KIJI_DEV_AUTH` で結果が変わらないように。ほかの変数を `.dev.vars` で上書きしたときの影響は確かめていない）。`exports.default` の型は、各 Worker の `src/worker-globals.d.ts` で宣言した
  > 人間に任せること: docs/architecture.md の技術スタックの表と ADR 0005 の本文に、旧名の `@cloudflare/vitest-pool-workers` が残っている
- [x] アダプタを workerd 上でも確かめる: `packages/adapter-cloudflare` のテストを、偽物の D1・R2 ではなく Miniflare の D1・R2 でも流す（`batch` が本物の D1 で通るか、長さの分かるストリームを R2 に保存できるか）。`wrangler.jsonc` を持たないパッケージなので、`cloudflareTest` の `miniflare` オプションでバインディングを用意する
  > 対応: `vitest.config.mts` に `adapter-cloudflare (workerd)` のプロジェクトを足し、`miniflare` オプションで D1（`DB`）・R2（`MEDIA`）と `compatibility_date`（2026-12-01。apps/* の `wrangler.jsonc` とそろえ、両方にそのことをコメントで書いた）を渡した。`database.workerd.test.ts` で、`batch` の文がまとめて実行されることと、途中の文が失敗するとそれより前の文も取り消されること（`batch` をトランザクションとして使う前提）を確かめた。`storage.workerd.test.ts` で、put・get・delete、リクエストの body と `FixedLengthStream`（長さの決まったストリーム）を保存できること、長さの分からないストリームを R2 が拒否すること、Content-Type なしで保存されたものを `application/octet-stream` として返すことを確かめた。バインディングの型は `src/workerd-test-env.d.ts` で宣言した。偽物を使う Node 上のテストは、Drizzle が組み立てる SQL や、ストリームを読み替えずに渡すことの確認のために残した
- [x] 日付を計算するロジックができたら、その単体テストを workerd 上でも流す（ネイティブの Temporal と polyfill で `Intl.DateTimeFormat` の表示が違う可能性があるため。[ADR 0005](docs/decisions/0005-temporal-polyfill.md)）
  > 対応: `packages/core` の日時・日付・タイムゾーン・UUID v7・時計の単体テストを `src/date-suite.ts`（`@kiji/core/testing/dates`）でまとめて読み込み、`packages/adapter-cloudflare/src/dates.workerd.test.ts` から workerd で流す。テストは書き写さず、Node 上と同じファイルを使う。`vitest.config.mts` と CI は変えていない。日付を扱うロジックを足したら、そのテストを `date-suite.ts` に足す。管理画面の `local-date-time.ts` はブラウザでだけ動くので入れない（ネイティブと polyfill の両方で流すテストが前からある）。`Intl` で日付を表示するコードは、まだない
- [x] `apps/*`・`packages/*` を作ったら、`knip.jsonc` を workspace 構成（`workspaces`）に書き直す（今はルートの 1 プロジェクトとして、`backend`・`frontend`・`db` のパスを直接指定している）
  > 対応: `packages/core` を作った時点で、Knip がトップレベルの `entry`・`project` を無視するようになったので、ここで書き直した。`apps/*` は Worker を作るときに足す。ルートの設定は、`backend`・`frontend`・`db` を消すときに消す

### 現行コードの整理

- [x] `frontend/`（Next.js + OpenNext）を廃止する。`next`、`@opennextjs/cloudflare`、`@storybook/nextjs-vite` を外す
  > 対応: `frontend/` と、OpenNext 用の `cloudflare-env.d.ts` を消した。ルートの package.json から `next`・`@opennextjs/cloudflare`・`react`・`react-dom`・`@types/react`・`@types/react-dom`（管理画面は `packages/admin-ui` が自分で持つ）と、`dev`・`build`・`start`・`cf:*` のスクリプトを外した。Storybook は設定（`frontend/.storybook`）とストーリーが `frontend/` にしかなかったので、`storybook`・アドオン・`@storybook/nextjs-vite` と `storybook`・`build-storybook` のスクリプトもまとめて外した（入れ直しは下のタスク）。あわせて `tsconfig.json` の参照、`knip.jsonc`、`scripts/typecheck.sh`・`scripts/check-boundaries.sh`、oxfmt・oxlint の除外、`.gitignore`、`vitest.config.mts` の除外から `frontend`・Next.js の指定を消した
- [x] Storybook を `@storybook/react-vite` で入れ直す（`frontend/` と一緒に外したので、`packages/admin-ui` のコンポーネント用に設定し直す。アドオンは a11y・docs を使っていた。Knip の「.mdx が project に含まれない」というヒントが出ないように、stories の指定か `knip.jsonc` も見直す）
  > 対応: `packages/admin-ui` に Storybook 11（`@storybook/react-vite`、アドオンは a11y・docs）を入れ、`.storybook/main.ts`・`preview.ts` を置いた。依存は catalog でそろえた。Vite の設定は `packages/admin-ui/vite.config.ts` をそのまま使う。スクリプトは `pnpm --filter @kiji/admin-ui storybook`（開発サーバー、6006 番）と `build-storybook`。MDX はまだ書かないので、stories の指定をストーリーのファイルだけにした（Knip の .mdx のヒントは出なくなった）。利用状況の送信（telemetry）は止めた。`.storybook/*.ts` は `packages/admin-ui` の tsconfig で型チェックする。ストーリーはまだ 1 つもない（`storybook build` は「ストーリーがない」と警告するが成功する）。コンポーネントを作るタスクで足す
- [x] `frontend/src/app/api/[[...route]]` を廃止し、API は Hono に寄せる
  > 対応: `frontend/` ごと消した。API は `packages/api-admin`・`packages/api-public`（Hono）にある
- [x] `packages/db/src/schema.ts` のサンプル（`employees`）と `backend/` の employees サンプルを削除する。あわせて `knip.jsonc` の `ignore` と `ignoreDependencies` から、サンプルのための項目を外す
  > 対応: `packages/db/src/schema.ts` を空のモジュールにし（`core` の `Database` がこのモジュールの型を使うので、ファイルは残した）、`backend/src` の employees のサンプル（domain・application・infrastructure と `presentation/routes/test`）を消した。`knip.jsonc` からサンプルのための `ignore` と `ignoreDependencies` を外した。サンプルだけが使っていた `valibot`・`@hono/standard-validator` は、ルートの package.json と catalog から外した（Valibot は ADR 0001 で採用済み。入力の検証を書くパッケージで catalog に入れ直す）。`schema.ts` が空のあいだは `packages/db` の `drizzle-orm` が使われていないように見えるので、Knip の `ignoreDependencies` に入れた（テーブルを足したら外す）
- [x] `backend/` を消す（employees のサンプルを消したあとは、`/` で `{}` を返すだけの Hono アプリと設定だけが残っている。API は `packages/api-*`、Worker は `apps/*` に移った）。あわせて、ルートの `backend:*` スクリプト・`hono`・`@cloudflare/vite-plugin` などルートの依存、`tsconfig.json` の参照、`knip.jsonc` のルートの設定、`worker-configuration.d.ts` と、`.oxfmtrc.json`・`.oxlintrc.json` でそれを除外している指定、`scripts/typecheck.sh`・`scripts/check-boundaries.sh` の `backend` を整理する。下の `pnpm backend:build` のタスクは、これで不要になる
  > 対応: `backend/` と、`backend/` だけが使っていた `worker-configuration.d.ts` を消した。ルートの package.json から `backend:*` のスクリプトと、ルートでは使われなくなった `hono`・`@cloudflare/vite-plugin`・`@cloudflare/workers-types`・`wrangler` を外した（どれも使う `apps/*`・`packages/*` が自分の依存として持っている）。ルートに wrangler がなくなったので、`apps/*/wrangler.jsonc` の `$schema` はそれぞれの `node_modules` を指すようにした。`tsconfig.json` の参照、`knip.jsonc` のルートの `entry`・`project`・`vite`（`@typescript/native-preview` の除外は残した）、oxfmt・oxlint の除外、`scripts/typecheck.sh`・`scripts/check-boundaries.sh` から `backend` を外した
- [x] package.json の `name` と scripts を新しい構成に合わせる
  > 対応: `name` を `kiji` にした（各パッケージの `@kiji/*` に合わせた）。古い構成のスクリプト（`dev`・`build`・`cf:*`・`backend:*`・`storybook`）は、`frontend/`・`backend/` を消すときに外してある。ルートから各パッケージのよく使うスクリプトを呼べるように、`dev:admin`（管理画面と admin-worker。`@cloudflare/vite-plugin`）、`dev:public`（public-worker の `wrangler dev`）、`build`（管理画面のビルド。admin-worker が配信する静的ファイル）、`storybook` を足した
- [x] `pnpm backend:build` が失敗している（`backend/vite.config.ts` が CommonJS として読み込まれ、ESM 専用の `@cloudflare/vite-plugin` を `require` できない。Node 22 でも同じ）。`apps/*` に作り直すときに ESM で読み込まれるようにする（`"type": "module"` や `vite.config.mts`）
  > 対応: `backend/` を消したので不要になった。`apps/admin-worker` の `vite.config.ts` は、パッケージが `"type": "module"` なので ESM として読み込まれる
- [x] README を本プロジェクトの内容に更新する
  > 対応: テンプレート（Next.js）の README を、kiji の説明・開発中であること・構成・ローカルでの動かし方・スクリプト・開発の進め方（AGENTS.md・TODO.md・ADR）に書き直した。ライセンスとデプロイの手順は、決まってから足す

### アダプタのインターフェース（`packages/core`。人間が決定済み: 2026-12-22、[ADR 0007](docs/decisions/0007-adapter-interfaces.md)）

- [x] `Database`: Drizzle の SQLite インスタンス。トランザクションは **D1 の `batch` 前提**で書く（対話的トランザクションは使わない）
- [x] `Storage`: put / get / delete。S3 互換 API の形に揃える（署名付き URL は持たない。メディアは Worker のルートで返す。ADR 0007）
- [x] `ResponseCache`（ADR 0007 では `Cache`。グローバルな `Cache` 型と重なるので名前を変えた。人間が決定済み: 2026-12-22）: get / put / delete（Cache API はデータセンターごとなので、公開・更新時の消し方は別の ADR で決める。ADR 0007）
- [x] `Adapters`: 上の 5 つをまとめた型。`createAdminApp(adapters)`・`createPublicApp(adapters)` にリクエストごとに渡す（ADR 0007）
- [x] `Auth`: リクエストから編集者を特定する（Cloudflare では Access の JWT 検証）
- [x] `Clock`: 現在時刻を `Temporal.Instant` で返す（予約公開のテスト用）

---

## 設計フェーズ: 全体のアーキテクチャ（人間と会話しながら進める）

フロントエンドとバックエンドを本格的に実装する前に、全体の設計を人間と会話しながら決める（2026-12-23 に人間が決定）。Phase 0 が終わってから、Phase 1 の実装より先に行う。

進め方:
- AI は単独で決めず、ADR も単独で書き進めない。1 テーマずつ、論点・選択肢・推奨案を会話で示し、人間と話して決める
- 決まったことは ADR（承認）と docs/architecture.md に記録し、Phase 1 以降のタスクに反映する
- `pnpm next-task` でこの節のタスクが出たら、実装に進まずに、人間に会話を始めるかを確かめる
- 順番は目安。話しながら入れ替えたり、テーマを足したりしてよい

- [x] 全体像: 誰が何をするか（編集者・開発者・閲覧者）、MVP で通す流れ、画面と API の一覧のたたき台
  > 対応: [ADR 0010](docs/decisions/0010-overview.md)（2026-12-24 に人間が会話で決定）。コレクションはリスト形式とオブジェクト形式の両方、コンテンツの ID は内部の UUID（変えない）と公開 API で使うスラッグ（変えられる）の 2 層、MVP にメディア一覧の画面を入れる、画像は public-worker の `/v1/media/:key` から API キーなしで配信する。Phase 1 のタスクに反映した
- [x] ドメインモデル: コレクション・フィールド・コンテンツ・メディア・API キー・編集者と、コンテンツのステータスの遷移（下書き・公開・予約）
  > 対応: [ADR 0011](docs/decisions/0011-domain-model.md)（2026-12-24 に人間が会話で決定）。公開中の中身と下書きの中身を別に持つ。必須は公開するときに確かめ、公開中の記事と食い違うスキーマの変更は保存するときに拒否する（必須のフィールドを足すときは既定値を決める）。コレクションの名前は変えられるが、フィールドの ID・種類とコレクションの形式は変えられない。フィールドの種類は 7 つ。画像の alt は画像のフィールドに保存する。編集者は Access を通った人を自動で登録する。日時は作成・更新・公開（初回）・改訂（最終）の 4 つ。Phase 1・2 のタスクに反映した
- [x] 移植性: Cloudflare・AWS・Google Cloud で動かすことを目標にするか
  > 対応: [ADR 0012](docs/decisions/0012-portability.md)（2026-12-24 に人間が会話で決定）。Cloudflare を第一にしつつ、AWS・Google Cloud・Docker も正式サポートの目標にする（作る時期は Phase 4 のまま）。DB は SQLite 系だけ（PostgreSQL は外部サービスを含めて対象にしない）で、AWS・Google Cloud の中に `sqld` を立てる構成と Turso に対応する。サービスはリポジトリのインターフェースだけを使い、Drizzle は infrastructure 層に閉じ込める。ランタイムは Workers 版と `apps/node-server`（常駐と Lambda）の 2 つ。認証はプロキシ（Access・IAP・ALB の OIDC）の JWT を基本にし、組み込み認証はあとで足す。Phase 1 でテスト用の libSQL アダプタを作る。Phase 1・4 のタスクに反映した
- [x] バックエンドの構成: `core` の層（domain / application）の切り方、リポジトリのインターフェース（domain に置き、Drizzle は infrastructure 層に閉じ込める。[ADR 0012](docs/decisions/0012-portability.md)）、エラーの表し方、`batch` と楽観ロックの使い方、`api-admin`・`api-public` との分担
  > 対応: [ADR 0013](docs/decisions/0013-backend-structure.md)（2026-12-24 に人間が会話で決定）。リポジトリの Drizzle による実装は `packages/db` に置き、`core` は Drizzle に依存しない。`Adapters` の `database` を `repositories` に置き換える（ADR 0007 の一部を置き換え）。リポジトリは集約ごとに作り、保存の中で `batch` を使う。楽観ロックに失敗したら `batch` 全体が何も変えないことをテストで保証する。予想できる失敗は戻り値、障害は例外。`core/domain` はブラウザでも動かし、管理画面とバリデータを共有する。`core` の入口を `@kiji/core`・`/admin`・`/public` に分け、`api-public` は `/public` だけを使う。Phase 1 のタスクに反映した
- [x] DB 設計: テーブルとカラム、日時の保存形式（ISO 8601 の文字列か UNIX 時刻か）、フィルタ・ソート用の生成カラム、多言語対応（Phase 2）を後から足せる形
  > 対応: [ADR 0014](docs/decisions/0014-db-design.md)（2026-12-24 に人間が会話で決定）。テーブルは `collections`・`contents`・`media`・`media_usages`・`editors`・`api_keys`。日時は ISO 8601 の文字列（ミリ秒 3 桁・末尾 Z に固定）、ID は UUID v7。`contents` は `draft_data` と `published_data` の 2 つの JSON の列を持ち、状態はその有無で決まる。`media_usages` の外部キーで使用中の画像の削除を DB が禁止する。楽観ロックは連番の `version` と、食い違ったらエラーにするトリガーで行い、`batch` 全体を取り消す。生成カラムは Phase 2、多言語は別のテーマで決める。Phase 1 のタスクに反映した
- [x] 管理 API の設計: エンドポイントの形、エラーのレスポンスの形、認証できないときの 401 の本文
  > 対応: [ADR 0015](docs/decisions/0015-admin-api.md)（2026-12-24 に人間が会話で決定）。REST と JSON で、コレクションの下にコンテンツを置く形。スラッグの変更は下書きとは別の操作ですぐ反映する。公開のリクエストに中身を含めて「保存して公開」を 1 回で行う。画像は 1 枚につき 1 回、本文にそのまま入れて Worker を通して送る（署名付き URL は大きなファイルを扱うときに見直す）。エラーは `{ error: { code, message, details } }` で、画面は `code` から i18n で文言を出す。401 を受けたら管理画面はページを読み込み直す。Phase 1 のタスクに反映した
- [x] 公開 API の設計: エンドポイントの形、レスポンス・エラーの形、API キーの受け取り方と保存の仕方、CORS
  > 対応: [ADR 0016](docs/decisions/0016-public-api.md)（2026-12-24 に人間が会話で決定）。`media` をコレクション名の予約語にする。1 件はフィールドを一番上の階層に並べ（microCMS と同じ。システムの項目はフィールドの ID の予約語）、一覧は `{ contents, totalCount, offset, limit }`。API キーは `Authorization: Bearer` で受け取り、`kiji_` で始まるキーの SHA-256 を保存する。CORS は MVP では許可せず、Phase 2 で許可するオリジンの設定を足す。エラーは管理 API と同じ形、日時は UTC。画像は `immutable` でキャッシュさせる。Phase 1・2 のタスクに反映した
- [x] 権限: 複数ユーザー・役割をどこまで作るか（architecture.md の未決事項）
  > 対応: [ADR 0020](docs/decisions/0020-permissions.md)（2026-12-24 に人間が会話で決定）。決まった役割（管理者・編集者・閲覧者）にし、使い分けは Phase 3。MVP では `editors.role`（全員が管理者）と、サービスが必ず呼ぶ判定の関数 `can()` を用意しておく。役割を使い始めたら、すでにいる人は管理者のまま、新しく来た人は編集者から始まる。`GET /api/me` で役割とできる操作を返す。Phase 1・3 のタスクに反映した
- [x] リッチテキストの保存形式: Markdown / Tiptap の JSON / HTML（architecture.md の未決事項）
  > 対応: [ADR 0021](docs/decisions/0021-rich-text.md)（2026-12-24 に人間が会話で決定）。エディタは Tiptap、保存は Tiptap（ProseMirror）の JSON。公開 API は HTML の文字列を既定で返し、`?richText=json` で JSON を返す。HTML はリクエストのたびに `core/domain` の自作の純粋な関数で作る。使える要素は決まった一覧に限り、画像はメディアの ID と alt を持って `media_usages` で追う。Markdown のフィールドはあとで足す候補。Phase 2 のタスクに反映した
- [x] フロントエンドの構成: ディレクトリ構成、画面とルートの一覧、データ取得（TanStack Query）とフォーム（TanStack Form + Valibot）の方針、API の型をどう共有するか、UI 文言の i18n の仕組み
  > 対応: [ADR 0017](docs/decisions/0017-frontend-structure.md)（2026-12-24 に人間が会話で決定）。人間の指示で Functional Vertical Slice Architecture の記事を参考にし、`app`・`routes`（Application）→ `features`（機能ごと。互いに import しない）→ `@kiji/core`（Domain）・`data`（管理 API と queryOptions）→ `shared` の構成にした。依存のルールは oxlint の `no-restricted-imports` で守る。API の型は Hono の `hc` で共有する。純粋な計算と副作用を分け、現在時刻は引数で受け取る。UI 文言の i18n のライブラリは「多言語とタイムゾーン」で決め、それまでは機能ごとの `messages.ts` に日本語で集める。Phase 1 のタスクに反映した
- [x] 多言語コンテンツとタイムゾーン: 実装は Phase 2 だが、DB と API の形に効くので、方向性だけ先に決める
  > 対応: [ADR 0018](docs/decisions/0018-i18n-and-timezone.md)（2026-12-24 に人間が会話で決定）。中身はロケールごとに持ち（下書き・公開中・`version`・公開日時）、ID とスラッグはロケールで共通。最初から `content_locales` に中身を持ち、MVP は既定のロケールの 1 行だけを使う（ADR 0014 の一部を置き換え）。公開 API は `?locale=` で指定し、翻訳がなければフォールバックしない。ロケールとタイムゾーンは `settings` テーブルに持つ。人間の指示でフィールドの種類を「日付」（`PlainDate` の文字列）と「日時」（UTC）に分けた（ADR 0011 の一部を置き換え）。UI 文言は機能ごとの `messages.ts` による自作の小さな仕組み。Phase 1・2 のタスクに反映した
- [x] テストの方針: 単体・API・Workers 上・E2E のそれぞれで何を確かめるか
  > 対応: [ADR 0019](docs/decisions/0019-testing-strategy.md)（2026-12-24 に人間が会話で決定）。`core/domain` は単体テスト、`db` のリポジトリは同じテストを D1 と libSQL の両方で流す。サービスは単体ではテストせず、API のリクエスト単位のテストで本物のリポジトリ（libSQL のメモリ上の DB）を通して確かめる。管理画面のコンポーネントはストーリーを Storybook の Vitest 連携でテストにする。ブラウザを使うテスト（`pnpm test:ui`・`pnpm test:e2e`）は `verify` に入れず CI の別のジョブで流す。カバレッジの数値の目標は設けない。Phase 1 のタスクに反映した

---

## Phase 1: MVP（10tera.dev で使える状態）

目標: 「スキーマを 1 つ定義 → 入稿 → 公開 API で取得 → 10tera.dev に表示」を 1 本通す。

上の「設計フェーズ」で決めたことに沿って実装する。設計フェーズが終わるまで、この Phase の実装には入らない。

### DB 設計（[ADR 0014](docs/decisions/0014-db-design.md)）

- [x] `collections`: `id`・`name`（URL に使う名前。一意）・`label`（表示名）・`kind`（リストかオブジェクトか）・`fields`（フィールド定義の JSON。スキーマ変更に DB マイグレーションを要しない）・`version`・作成・更新日時（[ADR 0010](docs/decisions/0010-overview.md)）
  > 対応: `packages/db/src/schema.ts` に定義した。`kind` は `list`・`object` に限り（値は `collectionKinds` から組み立てる）、`fields` は JSON の配列に限る（どちらも CHECK 制約）。`fields` の中身の型は core/domain が持ち、リポジトリが読むときに検証するので、ここでは `unknown` の JSON にした（ADR 0013）。楽観ロックのトリガーとマイグレーションの生成は、それぞれのタスクで行う
- [x] `contents`: ロケールで共通のもの（`id`・`collection_id`・`slug`・作成日時・作成者。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  - [x] 内部の ID（UUID v7。変えない）と、スラッグ（`collection_id` と `slug` の組で一意。あとから変えられる）（[ADR 0010](docs/decisions/0010-overview.md)）
  - [x] オブジェクト形式のコレクションには、スラッグのない行が 1 つだけ入るようにする（`slug IS NULL` の部分インデックス）
  > 対応: `packages/db/src/schema.ts` に定義した。`collection_id` は `collections` への外部キー（`ON DELETE CASCADE`。コレクションは中身ごと削除する）。スラッグは空の文字列を CHECK 制約で弾き（使える文字は Valibot で縛る）、`collection_id` と `slug` の組で一意にし、`slug IS NULL` の部分インデックスで、スラッグのない行をコレクションごとに 1 つに限った。リスト形式の記事に必ずスラッグがあることは、コレクションの形式を見ないと決まらないので、アプリ（サービス）で守る。`created_by` の外部キーは `editors` を足すときに張る。一覧の並べ替え用のインデックスは、検索を書くときに決める
- [x] `content_locales`: ロケールごとの中身を JSON カラムで持つ（EAV 形式の `content_values` は採用しない。`content_id` と `locale` の組で一意。MVP は既定のロケールの 1 行だけを使う。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  - [x] `draft_data` と `published_data` の 2 つの JSON の列。状態（下書き・公開中・公開中（下書きあり））は列の有無で決め、状態の列は持たない（[ADR 0011](docs/decisions/0011-domain-model.md)）。予約（`publish_at`）は Phase 2
  - [x] 更新日時・公開日時（初回の公開）・改訂日時（最後の公開）と、更新者
  - [x] `version`（楽観ロック用の連番）
  > 対応: `packages/db/src/schema.ts` に定義した。主キーは `content_id` と `locale` の組。`content_id` は `contents` への外部キー（`ON DELETE CASCADE`）。`draft_data`・`published_data` は NULL か JSON のオブジェクトに限り、両方とも NULL の行（どの状態にも当たらない）は CHECK 制約で弾く。`locale` は空の文字列を弾く。公開中（`published_data` がある）なら公開日時と改訂日時を必須にした。公開日時は「初めて公開した日時」なので、非公開にしても消さない。`updated_by` の外部キーは `editors` を足すときに張る
- [x] `settings`: CMS 全体の設定をキーと値（JSON）で持つ（`locales`・`defaultLocale`・`timeZone`。既定値の行は「マイグレーション」の節で入れる。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > 対応: `packages/db/src/schema.ts` に `settings`（`key` が主キー、`value` は JSON、`updated_at`）を定義した。キーが空の文字列にならないことと、値が正しい JSON で、JSON の `null` でないことを CHECK 制約で確かめる。設定を足すたびにマイグレーションが要らないように、キーの種類は DB では縛らず、値の形は core がキーごとに検証する。既定値の行はマイグレーションの SQL で入れるので、「マイグレーション」の節に独立したタスクとして移した
- [x] `media`: R2 オブジェクトのメタデータ（`key`（ランダム）・元のファイル名・種類・サイズ・幅と高さ・アップロードした人と日時。alt はメディアではなく画像のフィールドに持つ。[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: `packages/db/src/schema.ts` に `media`（`id`・`key`・`filename`・`content_type`・`size`・`width`・`height`・`created_at`・`created_by`）を定義した。`key` は一意。受け付ける種類とサイズの上限はあとで設定で変えられるようにするので DB では縛らず、空の文字列と、整数でない値・0 以下の数だけを CHECK 制約で弾く（SQLite は INTEGER の列にも文字列を入れられるので `typeof` で型も確かめる）。幅と高さは公開 API が返すので必須。`created_by` の外部キーは `editors` を足すときに張る。一覧の並べ替え用のインデックスは、一覧の API を書くときに決める
- [x] `media_usages`: どのコンテンツがどのメディアを使っているか（下書きの中身と公開中の中身のどちらかで使っていれば 1 組）。記事の保存と同じ `batch` で書き換える。`media_id` は `ON DELETE RESTRICT`（使われているメディアは DB が消させない）、`content_id` は `ON DELETE CASCADE`
  > 対応: `packages/db/src/schema.ts` に定義した。主キーは `content_id` と `media_id` の組で、外部キーは上のとおり。ロケールの列は持たず、記事のどれかのロケールで使っていれば 1 組とする（ADR 0014・0018）。主キーは `content_id` が先頭なので、メディアから使用箇所を引くためと、削除のときの RESTRICT の確認のために `media_id` のインデックスを足した。記事を保存するときの書き直しは、「コンテンツ管理」の節に足したタスクで行う（あるロケールを保存するときも、全ロケールの中身から組を作り直す）
- [x] `editors`: Access を通った人を、初めてアクセスしたときに登録する（メールアドレスと Access の ID。[ADR 0011](docs/decisions/0011-domain-model.md)）。`contents.created_by`・`content_locales.updated_by` などの作成者・更新者の列を、`editors` への外部キーにする。`role` の列を持ち、MVP では全員が管理者（[ADR 0020](docs/decisions/0020-permissions.md)）
  > 対応: `packages/db/src/schema.ts` に `editors`（`id`・`auth_id`・`email`・`role`・`created_at`）を定義した。Access の ID の列は、Access 以外のプロキシの JWT も使えるように（ADR 0012）、`Auth` アダプタのコメントにある「認証基盤での ID」から `auth_id` と名付け、一意にした（メールアドレスは変わりうるので一意にしない）。`role` は `admin`・`editor`・`viewer` に限る（3 つとも今から CHECK に入れ、Phase 3 で表を作り直さずに済むようにした）。既定値は DB に持たず、登録するサービスが決める。`contents.created_by`・`content_locales.updated_by`・`media.created_by` を `editors` への外部キーにした。編集者は消さないので `ON DELETE RESTRICT` にし、参照されている編集者の削除は DB が拒む。登録の処理は「管理系の認証」のタスクで行う
- [x] 「この編集者はこの操作をしてよいか」を判定する純粋な関数（`can(editor, action)`）を `core/domain` に置く（[ADR 0020](docs/decisions/0020-permissions.md)）
  - [x] 役割の一覧（`admin`・`editor`・`viewer`）と操作の一覧を `core/domain` に定義し、`can()` と単体テストを書く。MVP では `admin` はすべて許可する。`editor`・`viewer` の中身は Phase 3「チーム利用」で決めるので、それまでは安全側に倒してすべて拒否する
  > 対応: `packages/core/src/domain/permissions.ts` に `editorRoles`・`actions`・`can()` を置き、`@kiji/core` から export した。操作は管理 API のエンドポイント（ADR 0015）に対応させ、Phase 3 で役割ごとに分けられるように、編集・公開・削除などを別の操作にした（`collection:*`・`content:*`・`media:*`・`apiKey:*`・`settings:*` の 17 個）。`can()` は役割だけを見るので、引数は `{ role }` を持つものにした。単体テストで、`admin` はすべて許可し、`editor`・`viewer` と知らない役割はすべて拒否することを固定した（知らない役割でも例外で落とさず拒否する）。`settings:*` は ADR 0020 の役割の表の「設定」から足した（設定のエンドポイントは Phase 2）
  > メモ: サービスが操作の最初に必ず `can()` を呼ぶことと、その書き忘れを API のテストで確かめることは「バックエンドの基盤」に、`GET /api/me` は「管理系の認証」に移した（どちらも、まだないサービスと編集者の登録に依存するため）
- [x] `api_keys`: 名前・ハッシュ・先頭の数文字（一覧で見分けるため）・作成日時・失効日時（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: `packages/db/src/schema.ts` に `api_keys`（`id`・`name`・`key_hash`・`key_prefix`・`created_at`・`revoked_at`）を定義した。`key_hash` はキーの SHA-256 を 16 進数の小文字で持ち、一意にした（リクエストのキーをハッシュにしてこの列で引くので、一意のインデックスがそのまま使える）。64 文字の 16 進数の小文字であること、`key_prefix` が `kiji_` と 4〜8 文字であること（発行のバグでキー全体が入り、平文のキーが残るのを防ぐ）、名前が空の文字列でないこと、失効日時が作成日時より前でないことを CHECK 制約で確かめる。失効しても行は消さず、`revoked_at` が NULL なら有効。ADR 0014 の表にないので、発行した編集者の列は持たせていない
- [x] 楽観ロックのトリガー: `content_locales`・`collections` の更新で、`version` が「元の版 + 1」でなければ `RAISE(ABORT, 'version_conflict')` にする。マイグレーションに SQL として書く。リポジトリはこのエラーを「競合」の戻り値に変える
  > 対応: `packages/db/migrations/0001_add_version_triggers.sql` に `content_locales_version_check`・`collections_version_check`（`BEFORE UPDATE`。`NEW.version <> OLD.version + 1` なら `RAISE(ABORT, 'version_conflict')`）を書いた。版を進め忘れた更新もエラーになる。リポジトリでエラーを「競合」の戻り値に変える処理は、「バックエンドの基盤」の楽観ロックのテストのタスクに書き足した。sqlite3 で、版が古い・進め忘れ・2 つ進めた更新が弾かれ、トランザクション全体を取り消すと `media_usages` の書き換えも戻ることを確かめた。D1 と libSQL でのテストは「バックエンドの基盤」と libSQL のテストのタスクで行う
- [x] 日時は UTC の ISO 8601 の文字列で保存し、形式をミリ秒 3 桁・末尾 `Z` に固定する。Temporal の `Instant` との変換を 1 か所にまとめ、テストで形式を固定する。SQLite の `datetime('now')` などは比較に使わない
  > 対応: `packages/core/src/domain/instant.ts` に `formatInstant`（`Instant` → 文字列。ミリ秒より細かい部分は切り捨て）・`parseInstant`（文字列 → `Instant`。形が違えば RangeError）・`isInstantText`（形の検証）を置き、`@kiji/core` から export した。記事の「日時」のフィールドの値の検証でも使うので、`db` ではなく `core/domain` に置いた。年が 4 桁に収まらない日時（文字列の大小と前後が食い違う）は保存させない。ない日付・うるう秒・SQLite の `datetime` の形などを弾くこと、文字列の大小が日時の前後と一致することを単体テストで固定した
- [x] UUID v7 を作る関数（依存を増やさずに自分で書く）とテスト
  > 対応: `packages/core/src/domain/uuid-v7.ts` に `createUuidV7(now, random?)` を置き、`@kiji/core` から export した。時刻はサービスが `Clock` アダプタから渡し、乱数は省けば `crypto.getRandomValues`（Web 標準）で作る（テストでは固定する）。単体テストで、RFC 9562 の例と同じ値になること、版と種類のビット、先頭 48 ビットの時刻、時刻の順に並ぶこと、48 ビットに収まらない時刻を弾くことを固定した。同じミリ秒の中の順序は乱数で決まり、保証しない（ADR 0014 の「ID の順で作成順になる」はミリ秒単位の意味とする。RFC 9562 の単調増加のカウンタは入れない。2026-12-24 に人間が会話で決定）。Workers ではリクエストの処理中に時計が進まないので、1 回のリクエストでまとめて作った行は作った順に並ばない
- [x] libSQL で外部キーの制約を有効にする（D1 は既定で有効）。外部キーとトリガーが D1 と libSQL の両方で効くことを、`packages/db/migrations` の全マイグレーションを当てた DB でテストする（テーブルの作り直しでトリガーが消えたら落ちるようにする。`collections` の CHECK 制約（`kind`、`fields` が JSON の配列であること。配列でない JSON も弾くこと）と `name` の一意、`contents` のスラッグが空の文字列にならないこと・スラッグの一意・スラッグのない行は 1 つだけ・`collection_id` の外部キーと `ON DELETE CASCADE`、`content_locales` の `content_id` と `locale` の組の一意・`locale` が空の文字列にならないこと・2 つの JSON の列の制約（どちらかは必須、オブジェクトに限る）・公開中なら公開日時と改訂日時があること・`ON DELETE CASCADE`、`settings` のキーの一意・キーが空の文字列にならないこと・値が正しい JSON で `null` でないこと、`media` の `key` の一意・空の文字列を弾くこと・サイズと幅と高さが正の整数であること（文字列や小数も弾くこと）、`media_usages` の組の一意・2 つの外部キー・使われているメディアの削除を弾くこと（`ON DELETE RESTRICT`）・記事とコレクションの削除で組が消えること（`ON DELETE CASCADE`）、`editors` の `auth_id` の一意・空の文字列を弾くこと・`role` の CHECK、作成者・更新者の列（`contents.created_by`・`content_locales.updated_by`・`media.created_by`）の外部キーと、参照されている編集者の削除を弾くこと、`content_locales`・`collections` の版のトリガー（版が古い・進め忘れ・2 つ進めた更新を `version_conflict` で弾くこと、正しく +1 した更新は通ること）、`api_keys` の `key_hash` の一意・64 文字の 16 進数の小文字に限ること・`key_prefix` が `kiji_` と 4〜8 文字であること（長すぎる値と `kiji_` だけの値も弾くこと）・名前が空の文字列でないこと・失効日時が作成日時より前でないことも含める。`key_hash` は大文字を含む値、63 文字・65 文字の値を弾くことも確かめる）
  > 対応: テストの中身を `packages/db/src/constraint-suite.ts` の `describeSchemaConstraints(name, open)` にまとめ（`@kiji/db/testing/constraints` から使う）、libSQL は `packages/db/src/constraints.test.ts`（`createTestDatabase()`）、D1 は `packages/adapter-cloudflare/src/schema-constraints.workerd.test.ts`（`vitest.config.mts` の `readD1Migrations` で読んだマイグレーションを `applyD1Migrations` で当てる）から呼ぶ。上に挙げた制約をすべて、どの制約で弾かれたかまで（エラーのメッセージで）確かめ、両方で同じ 67 個のテストが通った。D1 では、行を消すテーブルの一覧がマイグレーションで作るテーブルをすべて含むことも確かめる。全マイグレーションを当てた DB で流すので、テーブルの作り直しでトリガーが消えれば落ちる。`cloudflare:test` の型のために、`packages/adapter-cloudflare/tsconfig.json` の `types` に `@cloudflare/vitest-plugin/types` を足した。`@kiji/db/testing/constraints` と `cloudflare:test` もテスト以外から import していないかを境界チェックで確かめる
- [x] 「日付」のフィールドの値は、タイムゾーンを持たない日付の文字列（`2026-12-24`。Temporal の `PlainDate`）で保存して、そのまま返す。「日時」は UTC の ISO 8601（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > 対応: `packages/core/src/domain/plain-date.ts` に `formatPlainDate`（`PlainDate` → 文字列。ISO 8601 以外の暦は ISO 8601 に直し、暦の注記は付けない）・`parsePlainDate`（文字列 → `PlainDate`。形が違えば RangeError）・`isPlainDateText`（形の検証）を置き、`@kiji/core` から export した。「日時」は `instant.ts` の形を使う。年は 0000〜9999 に限り、文字列の大小と日付の前後を一致させる。ない日付は、`Temporal.PlainDate.from` が文字列の解析で RangeError にする（`overflow` で丸められるのは年月日のオブジェクトを渡したときだけ）。ない日付・時刻付き・暦の注記付き・6 桁の年などを弾くことを単体テストで固定した。フィールドの値の検証（Valibot）で使うのは「コンテンツ管理」の日付のフィールドのタスクで行う
- [ ] `webhooks`（Phase 2 以降。送信先と発火するイベント）

### マイグレーション

- [ ] `wrangler d1 create kiji-cms` で D1 を作成し、両 Worker の `wrangler.jsonc` に同じ `database_id` を設定する
- [x] `pnpm db:generate` でマイグレーションファイルを生成する
  > 対応: 楽観ロックのトリガー（「DB 設計」）をマイグレーションに書くために前倒しした。`packages/db/migrations/0000_initial.sql` に MVP の 8 つのテーブルを生成した（D1 の作成と適用はしていない）。生成し直すたびに書き換わる `migrations/meta/` は oxfmt の対象から外した。以後スキーマを変えたら、差分のマイグレーションを足す
- [x] `settings` の既定値の行（`locales` = `["ja"]`・`defaultLocale` = `"ja"`・`timeZone` = `"Asia/Tokyo"`）を入れるマイグレーションを書く（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > 対応: `pnpm db:generate --custom --name seed_default_settings` で `packages/db/migrations/0002_seed_default_settings.sql` を作り、3 行を入れる SQL を書いた。`updated_at` は `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')` で、保存する日時の形（ミリ秒 3 桁・末尾 Z）にそろえた。`createTestDatabase()` の DB にはこの 3 行が入るようになったので、行が入っていて値と日時の形が正しいことを `testing.test.ts` で確かめ、D1 でも、このマイグレーションの SQL を実行し直して同じことを確かめる（当て済みのマイグレーションは飛ばされ、ほかのテストが行を消していることもあるため）。行のない DB を前提にする制約のテストでは、消すテーブルの一覧（`TABLES_IN_DELETE_ORDER`）を `constraint-suite.ts` にまとめ、libSQL でも D1 と同じく全テーブルの行を消すようにした
- [x] ローカル D1 にマイグレーションを適用する
  > 対応: ローカルの D1（`.wrangler/state`）は Worker のディレクトリごとにできていたので、保存先を、リポジトリのルートの `.wrangler/state` にそろえた（admin-worker の `vite.config.ts` の `persistState`、`dev:wrangler` と public-worker の `dev` の `--persist-to`）。当てるコマンドとして `pnpm db:migrate:local`（admin-worker の設定で `wrangler d1 migrations apply DB --local --persist-to ../../.wrangler/state`）を足し、README に書いた。実行して 3 つのマイグレーションが当たり、public-worker の設定から `wrangler d1 execute --local` で設定の既定値の 3 行を読めること、2 回目は「当てるものがない」になることを確かめた。前の保存先（`apps/admin-worker/.wrangler/state`）は使われなくなった（Git の対象外なので差分には出ない）。wrangler のコマンドを手で打つときに `--persist-to` が要ることを README に書き、ローカルの D1 のファイルが `database_id` で決まることを両方の `wrangler.jsonc` のコメントに書いた。2 つの開発サーバーを同時に動かしたときに、片方の書き込みをもう片方が読めるかは、D1 を読むエンドポイントがまだないので確かめていない（下の「公開 API」に確かめるタスクを足した）
- [x] `wrangler types` で型を生成するかを見直す
  > メモ: `apps/*` は今のところ `@cloudflare/workers-types` と手書きの `Env` を使っている（ルートの `cf:types` は外した）。`wrangler types` の生成に切り替えるか、このタスクを消すかを、着手するときに見直す
  > 対応: 見直して、生成には切り替えず、`@cloudflare/workers-types` と手書きの `Env`（`apps/*/src/adapters.ts`）のままにした。理由は 3 つ。(1) `wrangler types` は `.dev.vars` も読んで `Env` を作るので、admin-worker の `KIJI_DEV_AUTH`（ローカルにだけ置く）の有無で、生成される型がマシンごとに変わる。設定の `secrets.required` や `--env-file` で `.dev.vars` を読ませないこともできるが、`secrets` を書くとローカル開発で宣言したキーしか `.dev.vars` から読まれず、`required` に入れるとデプロイのときに本番の Worker にあるかを確かめるようになるので、本番に置かない `KIJI_DEV_AUTH`（ADR 0009）とは両立しない。(2) 既定ではランタイムの型も一緒に生成され、型の出どころ（今使っている `@cloudflare/workers-types`。ADR 0005 の「影響 > 型」で挙げた選択肢）が変わる（`--include-runtime false` で `Env` だけにはできるが、(1) は残る）。(3) `Env` は Worker ごとに 2〜5 個のバインディングしかなく、手書きなら `KIJI_DEV_AUTH` を省略できる型と、その理由のコメントを付けられる。手書きの `Env` と `wrangler.jsonc` の食い違いに気づけるように、各 Worker の `index.workerd.test.ts`（`wrangler.jsonc` の設定のまま動かす）に、`Env` の必須のキーが実際の `env` にそろっていることを確かめるテストを足した。キーの一覧の必須・省略できるの分類は `Env` の型から導いた型で `satisfies` するので、`Env` にキーを足したり必須かどうかを変えたりして一覧を直し忘れると型エラーになる。確かめるのは「`Env` のキーが `env` にある」向きだけで、`wrangler.jsonc` に足したバインディングを `Env` に足し忘れることや、型の取り違え（`DB` に R2 を割り当てるなど）は見ていない（ないキーを一覧に足すとテストが落ちることも確かめた）。バインディングが 10 個を超えるなど手書きがつらくなったら、`--include-runtime false` と `--check` での生成を見直す

### バックエンドの基盤（[ADR 0013](docs/decisions/0013-backend-structure.md)）

- [x] リポジトリの Drizzle による実装を `packages/db` に置く形にし、`core` の依存から `drizzle-orm` と `@kiji/db` を外す
  > 対応: 依存の向きを `db` → `core` に変えた。`core` の `Database`（Drizzle の型を持つ）を `packages/db/src/database.ts` に移し、`core` の package.json から `drizzle-orm` と `@kiji/db` を外した。`@kiji/db` の入口を、リポジトリの束を作る `createRepositories(database)` と `Database` の型にし、テーブルの定義は `@kiji/db/schema` に分けた。役割の一覧は `db` の `editorRoles` を消し、`core` の定義を import して使う（2 か所にあったもののメモを片づけた）。`db` が `core` を import するので、`packages/db/tsconfig.json` の `lib` を `core` と同じ Web 標準の型（WebWorker）にした。`core` が Drizzle と `@kiji/db` を import していないかを `scripts/check-boundaries.sh` で確かめる（違反を置いて見つけることを確かめた）。`core` の `Database` を消すと `Adapters` の `database` も置き換えることになるので、下のタスクと 1 つの変更にした
- [x] `Adapters` の `database` を `repositories`（リポジトリの束）に置き換える。D1 から Drizzle を作り、`db` の関数でリポジトリの束にするところまでを Worker の入口（`adapter-cloudflare`）で組み立てる
  > 対応: `core/domain/repositories.ts` に `Repositories`（リポジトリの束）の型を置き、`Adapters` の `database` を `repositories` に置き換えた。リポジトリはまだ 1 つもないので、束は空の interface（lint の `no-empty-object-type` を 1 行だけ除外した）で、集約ごとのリポジトリはそれを使う機能を作るときに足す。`adapter-cloudflare` に `createD1Repositories(d1)`（D1 から Drizzle を作り、`createRepositories` で束にする）を置き、両 Worker の `adapters.ts` はこれを使う。`createD1Database` は `adapter-cloudflare` の中でだけ使う（入口からは export しない）。drizzle-kit で、スキーマが `core` を import しても読めて差分がないことを確かめた
- [x] 公開用のリポジトリは読み取りのメソッドだけを持つインターフェースにし、public-worker にはそれだけを渡す
  > 対応: `core/domain/repositories.ts` に公開用の束 `PublicRepositories`（読み取りのメソッドだけ。`published` などへの絞り込みもこの束のメソッドの中で行う）を置き、`PublicAdapters`（`Adapters` の `repositories` を `PublicRepositories` にしたもの）を足した。`createPublicApp` は `PublicAdapters` を受け取る。管理用の束を型で絞って渡すと実行時には書き込みのメソッドが残るので、`readOnlyStorage` と同じく実体も別に作る（`db` の `createPublicRepositories`、`adapter-cloudflare` の `createD1PublicRepositories`）。public-worker と `api-public` が管理用の束を作る関数を使っていないかを `scripts/check-boundaries.sh` で確かめる（違反を置いて見つけることを確かめた）。どちらの束もまだ空なので、型の上では管理用の `Adapters` も `PublicAdapters` に代入できてしまう。最初の公開用のリポジトリを足すときに、代入すると型エラーになることを `@ts-expect-error` などのテストで確かめる（`repositories.ts` のコメントにも書いた）
- [x] `core` の入口を `@kiji/core`（ドメイン。ブラウザでも動く）・`@kiji/core/admin`（管理用のサービス）・`@kiji/core/public`（公開用の読み取りサービス）に分ける（package.json の `exports`）
  > 対応: `packages/core/src/admin.ts`・`src/public.ts` を作り、package.json の `exports` に `./admin`・`./public` を足した。サービスはまだないので、今は管理用の `Adapters`・`Repositories` を `@kiji/core/admin` に、公開用の `PublicAdapters`・`PublicRepositories` を `@kiji/core/public` に移し、`@kiji/core` からは外した。`@kiji/core` には、ドメイン（日時・日付・権限・UUID v7）と、アダプタの部品（`Auth`・`Storage`・`ResponseCache`・`Clock`）のインターフェースと、どの環境でも同じ実装（`systemClock` など。Node や Workers の API は使わない）を残した。`api-public`・public-worker は `@kiji/core/public` から、`api-admin`・admin-worker は `@kiji/core/admin` から読むように直した（`api-public` は今 `@kiji/core/public` しか import していない）。サービスは機能を作るときにそれぞれの入口へ足す
- [x] `scripts/check-boundaries.sh` を、`api-public` は `@kiji/core/public` だけ、`admin-ui` は `@kiji/core` だけを import できるかを確かめる形に変える（名前のパターンで書き込み系を探す今のチェックを置き換える）
  > 対応: 名前のパターン（`createXxxService` など）と `api-admin` の文字列を探すチェックを消し、2 つのチェックに置き換えた。`api-public` は、kiji のパッケージ（`@kiji/...`）を `@kiji/core/public` からだけ import できる（`@kiji/core`・`@kiji/core/admin`・`api-admin`・`db` も禁止になる）。`admin-ui` は、core の入口のうち `@kiji/core` だけを使え、`@kiji/core/admin`・`@kiji/core/public` などの `@kiji/core/...` を禁止する（`hc` で使う `api-admin` の型などは縛らない）。`import ... from`・`export ... from`・`import "..."`・`import("...")` を見つけ、テストのファイルは除く。違反を置いて、それぞれが見つかり、許すものは通ることを確かめた。公開側でしか使わない `noEditorAuth`・`readOnlyStorage` は `@kiji/core` から `@kiji/core/public` に移した（`systemClock`・`noOpResponseCache` は両方の Worker が使うので `@kiji/core` に残した）
  > 対応（レビューを受けて）: 旧チェックは相対パスの `../../api-admin/...` にも当たっていたので、`api-public` から相対パスでパッケージの外のファイルを読む import と、`api-public` の package.json の依存に `@kiji/core` のほかの kiji のパッケージがあることも違反にした。`require(...)`・テンプレートリテラル・指定子が次の行に折り返された形も見つける。それぞれ違反を置いて確かめた
  > メモ: `admin-ui` のチェックは、下の oxlint の `no-restricted-imports` のタスクで lint に移せるなら、そのときに整理する
- [x] 管理用のサービスは、操作の最初に必ず `can(editor, action)` を呼ぶ。書き忘れがないかを API のリクエスト単位のテストで確かめる（役割で拒否されれば 403 になることを、操作ごとに確かめる。[ADR 0020](docs/decisions/0020-permissions.md)、[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  > メモ: 拒否したことを 403 で返すには下の Result の型とエラーの応答が要るので、下のタスクを先に進めた。サービスがまだ 1 つもないので、最初の管理用のサービス（スキーマ管理など）を作るときに、この仕組みとテストの形も一緒に作る。403 の `code` は ADR 0015 の表に例がない（`forbidden` などにするか、そのときに確かめる）
  > 対応: 「スキーマ管理」の「API の一覧・作成・取得」で作った。サービスは最初に `can()` を呼び、拒否したら `forbidden` を返す（`core/application/collections.ts`）。ルートの表には `api-admin/src/common-errors.ts` の `forbiddenError`（403）を展開する。書き忘れは `api-admin/src/permissions.test.ts` で見つける。管理 API の全ルートを「権限を確かめる」「確かめない」の表に分け、表にないルートがあれば失敗し、確かめるルートは何も許していない役割で 403 になることを確かめる。ルートを足したら表にも足す。403 の `code` は `forbidden` にした（ADR 0015 の表にないので、2026-12-26 に人間が確認した）
  > メモ: 今は `admin` 以外の役割がすべて拒否されるので、このテストでは「`can()` に渡す操作の取り違え」（作成なのに `collection:read` を渡すなど）は見つからない。Phase 3 で役割ごとに中身を分けるときに、役割と操作の組み合わせで確かめる
- [x] 予想できる失敗を返す戻り値の型（`{ ok: true, value } | { ok: false, error }`）を `core` に定義する。ルートで HTTP のステータスとエラーの本文（`{ error: { code, message, details } }`。[ADR 0015](docs/decisions/0015-admin-api.md)）に変える共通の処理を `api-admin`・`api-public` に置く
  > 対応: `core/domain/result.ts` に `Result<T, E>` と、それを作る `ok`・`err` を置き、`@kiji/core` と `@kiji/core/public` から export した。`api-admin`・`api-public` の `src/error-response.ts` に、エラーの応答を作る `errorResponse`（`details` を省くと `{}`）と、サービスの失敗（core の `ServiceError`。`{ code, details? }`）を `code` ごとの表（ステータスと `message`）に従って応答に変える `serviceErrorResponse` を置いた。表の型 `ErrorMapping` は、サービスが返しうる `code` をすべて書かないと型エラーになる（`@ts-expect-error` のテストで確かめた）。`code` が `string` に広がった失敗を渡すと、表が `{ [code: string]: ... }` になって空でも通ってしまうので、そのときも型エラーにした（`ServiceError` の型引数にも既定値を置かない）。共有のパッケージを作るほどの量ではないので、2 つのパッケージに同じファイルを置き、core を import する行のほかが同じかを `scripts/check-boundaries.sh` で確かめる。管理 API の 401 を `unauthenticated` の本文で返すようにした。予想できない障害は Hono の既定のまま 500 になる（本文の形は決めていない）
  > メモ: 公開 API の 405（書き込みのメソッド）は、ADR 0016 に `code` がないので本文が空のまま。公開用のサービスの失敗の `details` はそのまま外に出るので、下書きの中身や内部の ID を入れない（`ServiceError` のコメントに書いた）。最初の公開用のサービスを作るときに、出す項目をテストで固定する
- [x] 楽観ロックに失敗したとき、トリガーのエラーで `batch` 全体が取り消され、何も変わらないことを確かめるテストを書く（D1 と libSQL の両方で。[ADR 0014](docs/decisions/0014-db-design.md)）。リポジトリは `version_conflict` のエラーを「競合」の戻り値に変える（D1 と libSQL でエラーの形が違いうるので、両方でメッセージの見分け方を固定する）。更新の `WHERE` に `version = 読んだ版` を付けない（付けると、食い違ったときに 0 行の更新になってトリガーが動かず、エラーにならないまま `batch` の残りが確定する）
  > 対応: 制約のテスト（`packages/db/src/constraint-suite.ts`。D1 と libSQL の両方で流す）に「楽観ロックに失敗した batch」を足した。記事の保存と同じ形の `batch`（別のメディアの追加 → `content_locales` の更新 → 使用箇所の削除と追加）を、`WHERE` に版を付けずにクエリビルダーで組む。読んだ版が今の版と同じならすべて確定し、古ければ前の文も後ろの文も取り消されて何も変わらないことを確かめた。エラーを見分ける `isVersionConflictError`（`packages/db/src/version-conflict.ts`）を置いた。Drizzle が包んだ `cause` をたどり、メッセージに単語として `version_conflict` があるかで見分ける（`cause` が循環しても止まる）。D1 と libSQL の実際のエラーで、版の食い違いは true、ほかの制約（一意）のエラーは false になることを固定した。比較のためにテストの型（`ConstraintTestDatabase`）に `batch` を足した
  > メモ: リポジトリがまだないので、エラーを「競合」の戻り値に変える処理は下のタスクに分けた
- [x] 保存するリポジトリ（コレクション・記事のロケールごとの中身）は、保存の `batch` で受けたエラーを `isVersionConflictError` で見分け、`err({ code: "version_conflict" })` を返す（ほかのエラーは例外のまま投げる）。D1 と libSQL の両方で、リポジトリのテストで確かめる。最初に保存するリポジトリを作るときに行う
  > 対応: リポジトリを作ったときに実装済みだった（`collection-repository.ts`・`content-repository.ts` の `update`）。食い違いで `version_conflict` を返し、中身も画像の使用箇所も変えないことを、`repository-suite.ts` が D1 と libSQL の両方で確かめている。ほかのエラーを例外のまま投げることは、どちらの `update` にもテストがなかったので足した（コレクションは DB の制約に反する値、コンテンツはいない編集者での保存）。チェックが付いていなかったので、2026-12-27 に確かめて付けた

- [x] 予想できない障害（DB の障害、マイグレーションの漏れなど）の 500 の本文を、ADR 0015 のエラーの形（`{ error: { code, message, details } }`）にする（管理 API・公開 API の `app.onError`。今は Hono の既定のプレーンテキスト）。ADR 0015・0016 の表に 500 の `code` がないので、`code` の名前と、ログに残すものを決める（API の形なので、決まっていなければ ADR で提案する）
  > メモ: 編集者の登録（ADR 0025）で、管理 API のすべてのリクエストが認証のあとで D1 を引くようになり、500 になる経路がすべてのルートに広がったので足した（レビューの指摘）
  > 対応方針: [ADR 0031](docs/decisions/0031-internal-error.md)（2026-12-27 に人間が承認）
  > 対応: `api-admin`・`api-public` の `error-response.ts` に `handleUnexpectedError` を置き、`app.onError` に渡した。500 は `internal_error` で、例外の内容は入れない。ログは `{ message, method, path, errors }` で、`errors` は `core/domain/error-log.ts` の `toErrorLog` が例外と原因（`cause` と `AggregateError` の中身）から作る。Drizzle のエラーからは SQL に渡した値を除き、そのことを D1 と libSQL の実際のエラーで確かめる。DB の中身が壊れているときの原因も、Valibot の文言が値を含みうるので、場所・規則・値の型だけにした（`packages/db/src/stored-value-error.ts`。記事の中身は全体を 1 つの規則で確かめるので、場所は出ない）

### テスト用の libSQL アダプタ（[ADR 0012](docs/decisions/0012-portability.md)）

- [x] `@libsql/client` を catalog に足し、メモリ上の libSQL で `db` のリポジトリを動かせるようにする（テスト用）
  > 対応: `@libsql/client`（^0.18.0）を catalog と `packages/db` の devDependencies に足した（入れたあとも `drizzle-orm` は 1 つのまま）。`packages/db/src/testing.ts` に `createTestDatabase()` を置き、`@kiji/db/testing` から使えるようにした。メモリ上の libSQL に `migrations/` の全マイグレーションを当て、外部キーの制約を有効にした Drizzle を返す。リポジトリはまだないので、リポジトリの束を返す形にするのは下の `@kiji/db/testing` のタスクで行う。Node でしか動かないので、`testing.ts` と `src/**/*.test.ts` は `packages/db/tsconfig.node.json`（Node の型を入れる）で型を確かめ、本体の `tsconfig.json` からは外した。テスト以外から `@kiji/db/testing` を import していないかを `scripts/check-boundaries.sh` で確かめる。外部キーの制約は、D1 と同じくマイグレーションの前に有効にする。knip.jsonc に残っていた `drizzle-orm` の古い除外の設定も消した。テストで、全テーブルとトリガーがあること、外部キーの制約が有効なこと、呼ぶたびに別の DB になること、成功した `batch` の書き込みが残ること、`batch` の途中のエラーで全体が取り消されることを確かめた
- [x] リポジトリのテストを、D1（workerd）と libSQL の両方で同じように流せるようにする（D1 と libSQL の挙動の差をここで見つける）
  > 対応: 実装済みだった。`packages/db/src/repository-suite.ts` の `describeRepositories` に、管理用と公開用のリポジトリのテストを書き、libSQL では `packages/db/src/repositories.test.ts`、D1 では `packages/adapter-cloudflare/src/repositories.workerd.test.ts` から同じものを流す。どちらも `pnpm verify` に入る。DB の制約とトリガーも `constraint-suite.ts` で同じようにしている。コレクションとコンテンツの行を直接書き込むテスト（壊れた値と、前の版で保存した定義）だけは libSQL でしか流さない。チェックが付いていなかったので、2026-12-27 に確かめて付けた
- [x] `db` パッケージに `@kiji/db/testing` の入口を作り、libSQL のメモリ上の DB にマイグレーションを当ててリポジトリの束を返す処理を置く（入口と、マイグレーションを当てた DB を作る `createTestDatabase()` はできている。リポジトリができたら束を返す形にする。[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  > 対応: `createTestDatabase()` が、DB と一緒に管理用（`repositories`）と公開用（`publicRepositories`）の束を返すようにした。束を別々に組み立てていた `api-admin`・`api-public` のテストの土台と `db` のテストを、これを使う形にそろえた（`createTestAdminRepositories` は要らなくなったので消した）
- [x] `api-admin`・`api-public` のリクエスト単位のテスト（`app.request()`）の土台を作る。リポジトリは `@kiji/db/testing`、ストレージはメモリ上の実装、時刻は固定の `Clock`、認証は決まった編集者を返すもの。サービスはこのテストで確かめる（[ADR 0019](docs/decisions/0019-testing-strategy.md)）。`@kiji/db/testing` は Node の型を使うので、`packages/db` と同じように、テストのファイルを Node の型を入れた `tsconfig.node.json` で確かめる
  > 対応: `api-admin`・`api-public` に `src/testing.ts` を置き、`createTestAdminApp()`・`createTestPublicApp()` でテスト用のアダプタを組んだアプリを返すようにした。リポジトリは `@kiji/db/testing` の `createTestDatabase()` で作った DB から `createRepositories`・`createPublicRepositories` で作る。時刻は固定の `fixedClock(TEST_NOW)`、ストレージはメモリ上の `createMemoryStorage()`（この 2 つは、どの環境でも同じ実装として core に足し、`@kiji/core` から export した）。管理 API の認証は既定で `TEST_EDITOR` を返し、リポジトリのほかのアダプタは引数で差し替えられる。公開 API は public-worker と同じく、ストレージを `readOnlyStorage` で包み、編集者を認証しない（テストでメディアを置くための、書き込めるストレージも返す）。どちらも `close()` で DB を閉じる。Drizzle は `db` パッケージの中でだけ使う（ADR 0013）ので、DB そのものは返さない。`src/testing.ts` とテストは、`packages/db` と同じく Node の型を入れた `tsconfig.node.json` で確かめ、本体の `tsconfig.json` からは外した。`api-admin`・`api-public` の devDependencies に `@kiji/db` を足した。`scripts/check-boundaries.sh` では、各パッケージの直下の `src/testing.ts` をテストと同じく扱い（`api-public` の import の縛りの対象からパスで外す。package.json は `dependencies` だけを見る）、かわりに本番のコードが `@kiji/*/testing` と `src/testing.ts`（`.js` などの拡張子を付けた指定も）を import していないか、Worker・API の本体が `createMemoryStorage`・`fixedClock` を使っていないかを確かめるようにした（違反を置いて確かめた）
  > メモ: リポジトリの束は、上の `@kiji/db/testing` のタスクで `createTestDatabase()` が返すようになり、`src/testing.ts` もそれを使う形に置き換えた（2026-12-27）。公開 API のテストで記事などの行を入れる補助が要るときは、Drizzle を API に持ち込まずに `@kiji/db/testing` に置く

### 管理画面の基盤（人間が決定済み: 2026-12-21、[ADR 0002](docs/decisions/0002-tooling-and-admin-ui-stack.md)）

- [x] Tailwind CSS v4 を導入する
  > 対応: `tailwindcss` と `@tailwindcss/vite`（どちらも ^4.3.5。同じバージョンで上げるとコメントに書いた）を catalog と `packages/admin-ui` の devDependencies に足し、`packages/admin-ui/vite.config.ts` にプラグインを入れた。スタイルの入口は `src/styles.css`（`@import "tailwindcss"` だけ。テーマは shadcn/ui を入れるときに `@theme` で足す）で、`main.tsx` から読み込む。設定は CSS に書き、`tailwind.config.js` は使わない。ルートのレイアウトとダッシュボードの見出しにクラスを当て、`vite build` の CSS に使ったクラスだけが出ることと、admin-worker の開発サーバー（Cloudflare のプラグインと一緒に動かす設定）でも CSS が変換されることを確かめた。Storybook の `.storybook/preview.ts` でも `src/styles.css` を読み込み、ストーリーにも同じスタイルが当たるようにした
- [x] `src/` を `app/`・`routes/`・`features/`・`data/`・`shared/` に組み替える（今の `main.tsx`・`router.ts`・`query-client.ts` は `app/` に移す）。`@/` のエイリアスを設定する（[ADR 0017](docs/decisions/0017-frontend-structure.md)）
  > 対応: `main.tsx`・`router.ts`（とテスト）・`query-client.ts`・`styles.css`・生成される `routeTree.gen.ts` を `src/app/` に移した（`git mv`）。`routes/` はそのまま。`features/`・`data/`・`shared/` は、中身を置くタスク（shadcn/ui の `shared/ui`、`hc` のクライアントの `shared/infrastructure` など）で作る（git は空のディレクトリを持てないため）。`@/` → `src/` のエイリアスを `tsconfig.json` の `paths` に書き、Vite（`packages/admin-ui/vite.config.ts`）と Vitest（`vitest.config.mts` の node のプロジェクト）は `resolve.tsconfigPaths` でそれを読む（import する側に近い tsconfig を見るので、ほかのパッケージには影響しない）。`index.html`・ルーターのプラグインの出力先・Storybook の CSS の読み込みを直した。`routes/__root.tsx` と `app/router.test.ts` を `@/` で import する形にし、Vitest の設定を外すと解決できずに落ちることを確かめた。`vite build` と Storybook のビルドも通ることを確かめた。Knip は `routeTree.gen.ts` を既定の場所でしか生成物と見なさないので、`knip.jsonc` で `src/app/routeTree.gen.ts` を入口に足した（未使用の export がほかのファイルでは引き続き見つかることを確かめた）
  > メモ: shadcn/ui は `@/` のエイリアスと置き場所（`shared/ui`）を設定ファイルに書くので、shadcn/ui より先に行う（[ADR 0022](docs/decisions/0022-shadcn-ui-setup.md) の論点 5）
- [x] shadcn/ui を導入し、管理画面で使う基本コンポーネント（ボタン、フォーム部品、テーブル、ダイアログ、トースト）を揃える（下のサブタスクに分けた。コンポーネントの隣にはストーリーを置く。[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  > 決定: [ADR 0022](docs/decisions/0022-shadcn-ui-setup.md)（2026-12-25 に人間が会話で決定。土台は Base UI、トーストは Sonner、アイコンは lucide-react、今はライトだけ、`src/` の組み替えを先に行う）
  - [x] 初期設定: `components.json`（置き場所は `shared/ui`）、`src/app/styles.css` のテーマの色（`@theme`）。ルートのレイアウト（`src/routes/__root.tsx`）に Tailwind の導入のときに当てた仮の色（`bg-white`・`text-gray-900`・`border-gray-200`）を、テーマのトークン（`bg-background`・`text-foreground`・`border-border` など）に置き換える
    > 決定: [ADR 0023](docs/decisions/0023-shadcn-ui-style-and-font.md)（2026-12-25 に人間が会話で決定。スタイルは Nova、フォントは OS のフォントで Web フォントを使わない、`shadcn` を devDependencies に入れて `@import "shadcn/tailwind.css"` で読み込む）
    > 決定: [ADR 0024](docs/decisions/0024-cn-package.md)（2026-12-25 に人間が会話で決定。`cn()` は `clsx` と `tailwind-merge` ではなく `cn` パッケージを使う）
    > 対応: `shadcn` と `tw-animate-css` を catalog と devDependencies に足した。`packages/admin-ui/components.json` はスタイルを `base-nova`、置き場所を `@/shared/ui`（`lib` は `@/shared/lib`、`hooks` は `@/shared/hooks`）にした。`src/app/styles.css` に、CLI の初期設定を作業用のコピーで動かして出力されたテーマ（色・角の丸み）を写し、`@import "tw-animate-css"` と `@import "shadcn/tailwind.css"` を足した。フォントは Geist の代わりに日本語のフォントを含む OS のフォントの並びにし、ダークモード用の色（`.dark`）は残した。ルートのレイアウトの仮の色をトークン（`bg-background`・`text-foreground`・`border-border`）に置き換えた。今の CLI が足すコンポーネントは `import { cn } from "cn"` と直接 import するので、`shared/lib/utils.ts` は作らない（作っても使われず、Knip に未使用と報告される。ADR 0024 の「影響」には `utils.ts` を `export { cn } from "cn"` だけにすると書いたが、CLI が使わないので作らない）。`components.json` の `utils` は CLI が必須とするので `@/shared/lib/utils` を書いたが、ファイルはない（それを import するコンポーネントを足すと、型チェックとビルドで落ちて気づける）。`cn` は、使うコンポーネントを足すボタンのタスクで依存に入れる。この設定のコピーで `shadcn add button` を動かし、`src/shared/ui/button.tsx` に書き出されること、`utils.ts` がなくても動くこと、`styles.css` を書き換えないことを確かめた。`vite build` と Storybook のビルドも通り、出力した CSS にテーマの色とフォントが入ることを確かめた
  - [x] ボタンとフォーム部品（ボタン・入力欄・ラベル・複数行の入力欄・選択・チェックボックス・スイッチ）。最初に使うので、`cn` もここで依存に入れる（[ADR 0024](docs/decisions/0024-cn-package.md)）
    > メモ: `pnpm exec shadcn add` は、コンポーネントが使う依存のうち一部だけを package.json にバージョン付きで書き込む（このタスクでは `cn` だけで、`@base-ui/react` などは書かれなかった）。写したコンポーネントの import を見て、足りない依存を catalog に足し、`catalog:` にしてから `pnpm install` する。CLI の出力は oxfmt で整形される。`shadcn` 自体も `cn` の古い版（0.2.x）を依存に持つので、lockfile に `cn` が 2 つの版で並ぶが、古い方は CLI の中だけで使われ、バンドルには入らない
    > 対応: `pnpm exec shadcn add button input label textarea select checkbox switch` で `src/shared/ui/` に写した（CLI の出力は oxfmt で整形しただけで、中身は変えていない。`select.tsx` と `switch.tsx` の `"use client"` も CLI の出力のまま残した。SPA では効果がなく、害もない）。CLI が package.json に書いたのは `cn` だけだったので、`@base-ui/react`・`class-variance-authority`・`lucide-react`・`cn` を catalog に足し、dependencies を `catalog:` にした。`label.tsx` は oxlint の `jsx-a11y/label-has-associated-control` に引っかかるが、包むだけの部品で `htmlFor` は使う側が渡すので、その行だけ理由を書いて外した。コンポーネントごとに隣にストーリーを置き、文言は日本語で書いた（アイコンだけのボタンには `aria-label`、チェックボックスとスイッチはラベルで包む、入力欄と選択は `htmlFor` で結ぶ）。`src/shared/ui/*.tsx` は、まだ使わない部品も export するので、`knip.jsonc` で入口として扱った。Storybook のビルドで 7 つのコンポーネントの 21 のストーリーが出ることを確かめた。ブラウザでの見た目と a11y のパネルは、まだ人の目で確かめていない（`pnpm test:ui` のタスクで自動で確かめる）
  - [x] テーブル
    > 対応: `pnpm exec shadcn add table` で `src/shared/ui/table.tsx` に写した（新しい依存はない）。隣のストーリーは、記事の一覧（`caption` で何の表かを伝え、同じ文言の「編集」ボタンには、どの記事かを含む `aria-label` を付ける）と、記事がないときの表示の 2 つ。日時は表示用の文字列で書いた（管理画面ではまだ Temporal を使わない）。並べ替え・絞り込み・ページ送りは、記事の一覧の画面を作るときに足す。Storybook のビルドで 2 つのストーリーが出ることを確かめた。ブラウザでの見た目と a11y のパネルは、まだ人の目で確かめていない（`pnpm test:ui` のタスクで自動で確かめる）
  - [x] ダイアログ（ふつうのダイアログと、削除などの確認のダイアログ）
    > 対応: `pnpm exec shadcn add dialog alert-dialog` で `src/shared/ui/dialog.tsx` と `alert-dialog.tsx` に写した（新しい依存はない。CLI が `button.tsx` を上書きするか聞いてくるので、上書きしない）。中身は CLI の出力のままだが、`dialog.tsx` の閉じるボタンの文言（読み上げ用の `sr-only` と、フッターの閉じるボタン）だけは英語の `Close` だったので「閉じる」にした（i18n の仕組みを入れたら `messages.ts` に移す）。`alert-dialog.tsx` の `"use client"` は CLI の出力のまま残した。ストーリーは、ふつうのダイアログ（スラッグの変更）と確認のダイアログ（記事の削除）で、それぞれボタンを押して開くものと、開いた状態（`defaultOpen`）のものを置いた。Storybook のビルドで 4 つのストーリーが出ることを確かめた。ブラウザでの見た目・フォーカスの移動・Esc で閉じることは、まだ人の目で確かめていない（`pnpm test:ui` のタスクで自動で確かめる）
  - [x] トースト（アプリの入口に表示の場所を置く）
    > 対応: `pnpm exec shadcn add sonner` で `src/shared/ui/sonner.tsx` に写し、`sonner` を catalog に足して dependencies を `catalog:` にした。CLI は `next-themes` も依存に足し、その `useTheme()` でトーストのテーマを決めるが、管理画面は今はライトだけ（[ADR 0022](docs/decisions/0022-shadcn-ui-setup.md)）なので、`next-themes` は入れずにテーマを `light` に固定した（`ThemeProvider` がないと OS の設定に従って暗くなるため。ダークモードを入れるときに見直す）。Sonner の色を shadcn/ui のテーマに合わせる CSS 変数は、Sonner が自分の要素に付ける変数より優先させるためにインラインのスタイルで渡す。React の `CSSProperties` が CSS 変数のキーを受け付けず、oxlint の `no-unsafe-type-assertion` に引っかかるので、その行だけ理由を書いて外した。`cn-toast` のクラスは CLI の出力のまま残した（今のテーマの CSS には定義がなく、効果はない）。Sonner の既定の読み上げ文言（トーストの領域の `Notifications` と閉じるボタンの `Close toast`）は英語なので、「通知」「通知を閉じる」にした（i18n の仕組みを入れたら `messages.ts` に移す）。表示の場所（`Toaster`）はルートのレイアウト（`src/routes/__root.tsx`）に 1 つだけ置き、どの画面からも `toast()` で出せるようにした。隣のストーリーでは、ふつう・成功・エラーのトーストをボタンで出すものと、`play` で最初からトーストを出したもの（見た目と a11y のチェックのため）を置いた。Storybook と `vite build` のビルドが通り、2 つのストーリーが出ることを確かめた。ブラウザでの見た目と読み上げは、まだ人の目で確かめていない（`pnpm test:ui` のタスクで自動で確かめる）
- [x] React Compiler を有効にする（手作業の `useMemo` / `useCallback` は原則書かない）
  > 対応: `@vitejs/plugin-react` v6 は Babel を持たないので、README の Babel の手順に従い、`@rolldown/plugin-babel`・`@babel/core`（8 系）・`babel-plugin-react-compiler` を catalog と admin-ui の devDependencies に足し、`vite.config.ts` に `babel({ presets: [reactCompilerPreset()] })` を置いた。plugin-react には Rust 版の React Compiler を使う `compiler` オプションもあるが、README で実験的とされているので使わない（安定したら、Babel の 3 つの依存を外せるので見直す）。管理画面のビルドと Storybook は同じ `vite.config.ts` を使うので、どちらにも効く。圧縮しない `vite build` の出力に、コンパイラが入れるメモ化の印（`react.memo_cache_sentinel`）が入ることを確かめた（Storybook のビルドの出力にも入る）。lockfile の `@babel/core` の 7 系は、前から Storybook などの依存として入っていたもの
- [x] TanStack Form を導入し、Valibot のスキーマと組み合わせるフォームの共通部品を作る
  > 対応: `@tanstack/react-form` と `valibot` を catalog と admin-ui の dependencies に足した（Valibot は ADR 0001 で採用済みで、サンプルを消したときに catalog から外していたもの）。欄の見た目は `pnpm exec shadcn add field` で `src/shared/ui/field.tsx` と `separator.tsx` に写した（新しい依存はない。CLI が `label.tsx` を上書きするか聞いてくるので、上書きしない）。CLI の出力のうち oxlint に引っかかった 3 か所は、`==` を `===` に、エラーの一覧の `key` を配列の番号から文言に（文言で重複を除いたあとなので一意）直し、1 つの欄をまとめる箱の `role="group"`（`prefer-tag-over-role`）は、`fieldset` にすると既定の枠と余白が付き `FieldSet` と役割も重なるので、その行だけ理由を書いて外した。共通部品は `src/shared/ui/form.tsx` に置き、`createFormHook` で 1 行の欄（`TextField`）・複数行の欄（`TextareaField`）・送信のボタン（`SubmitButton`。送信中は押せない）を `useAppForm` に結び付けた。ラベル・説明・エラーと、それらを入力欄に結ぶ属性（`htmlFor`・`aria-describedby`・`aria-invalid`）は部品の中でそろえる。エラーをいつ・どう見せるか（触ったあとか送信を試みたあとにだけ見せる、文字列と Valibot の issue を `{ message }` にそろえて重複を除く）は `src/shared/lib/field-error.ts` の純粋な関数にして単体テストを書き、TanStack Form と Valibot を組み合わせたときにその前提のとおりになること（送信で全部の欄が触った扱いになる、スキーマのエラーが欄に届く）も、React を使わずに `FormApi` で確かめた。選択・チェックボックス・スイッチ・数値などの欄は、使う画面を作るときに専用の部品として足す（`TextField` などは値が string の欄にだけ使う）。validators に渡したスキーマの変換（trim など）は `onSubmit` の値に反映されないので、送る前に `v.parse` を通すこと、オブジェクト全体に付けた検証は `v.forward` で欄に向けることを `form.tsx` のコメントに書き、変換が反映されないことをテストで確かめた。`field.tsx` の `FieldError` の `useMemo` は、React Compiler に任せるので外した。ストーリーは、フォーム（記事のタイトルと概要）・欄の見た目・区切り線の 3 つで、Storybook のビルドで 5 つのストーリーが出ることを確かめた。ブラウザでの見た目と操作は、まだ人の目で確かめていない（`pnpm test:ui` のタスクで自動で確かめる）
  > メモ: 欄のエラーは `role="alert"` で読み上げ、`aria-describedby` でも入力欄に結んでいるので、`onChange` で検証すると入力のたびに読み上げ直されるかもしれない。`pnpm test:ui` のタスクで読み上げを確かめるときに、`aria-live="polite"` に変えるかを決める
  > メモ: Valibot の既定のエラーの文言は英語なので、今はスキーマに日本語の文言を書く。入稿のフォームで `@kiji/core` のバリデータ（API と共有する）を使うときに、文言をどこで日本語にするか（`@valibot/i18n` のような依存を足すか、エラーの種類から `messages.ts` の文言に変えるか）を決める。依存を足すなら ADR で提案する
  > 対応: エラーの種類から `messages.ts` の文言に変えた（`features/content-editor/content-form.ts`）。依存は足していない
- [x] Playwright を導入し、`pnpm test:e2e` で管理画面の E2E テストを実行できるようにする（CI では別ジョブで実行する）
  > 対応: `@playwright/test` を catalog と `apps/admin-worker` の devDependencies に足した。E2E は管理画面の SPA と管理 API の Worker を一緒に動かす開発サーバー（`apps/admin-worker/vite.config.ts`）に対して流すので、設定（`apps/admin-worker/playwright.config.ts`）とテスト（`apps/admin-worker/e2e/*.spec.ts`）は `apps/admin-worker` に置いた（新しいパッケージは作らない。型チェックは `tsconfig.node.json` に含めた。Vitest は `*.test.ts` だけを拾うので `*.spec.ts` とは重ならない）。開発サーバーは Playwright の `webServer` で起動し、ふだんの開発サーバーと取り違えないように E2E だけの番号（今は固定の 5180 ではなく、worktree の場所から決める）で `--strictPort` にした。ブラウザはまず Chromium だけ。今は、ダッシュボードが出ること、ないページで「ページが見つかりません」が出ること、`/api` の下が SPA の HTML ではなく管理 API から返ることの 3 本で、手元で通ることを確かめた。ルートに `pnpm test:e2e` を足し、CI（`.github/workflows/ci.yml`）に `verify` と並べて流す `e2e` のジョブを足した（Chromium を入れて流し、失敗したら `test-results/` を 7 日残す。ブラウザはキャッシュせず毎回入れるので、ジョブが遅くて困ったら `~/.cache/ms-playwright` を Playwright のバージョンをキーにして `actions/cache` で残す）。CI の開発サーバーの起動を待つ時間は 120 秒にした。CI のジョブはまだ GitHub で動かしていない（push したときに確かめる）。`test-results/` と `playwright-report/` は `.gitignore` に足した
  > メモ: 「スキーマを定義する → 入稿する → 公開する → 公開 API で取る」の流れ（[ADR 0019](docs/decisions/0019-testing-strategy.md)）を足すときに、次を決める。(1) 今の開発サーバーはローカルの D1・R2 をふだんの開発と同じ `.wrangler/state` に置くので、E2E のデータが混ざる。E2E だけの置き場所にし、流す前にマイグレーションを当てる。(2) 管理 API の認証を通すために、E2E の開発サーバーにローカル用の Auth のフラグ（`KIJI_DEV_AUTH`）を渡す方法。(3) 公開 API の Worker も `webServer` で一緒に起動する
  > 対応: 3 つとも決めて、流れを足した（Phase 1 の「E2E テスト」のタスク）
- [x] `@storybook/addon-vitest` と Vitest のブラウザで動かす仕組み（Playwright）を入れ、`pnpm test:ui` でストーリーをテストとして流す（アクセシビリティのチェックを含む）。`verify` には入れず、CI の別のジョブで流す（[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  > 対応: `@storybook/addon-vitest`・`@vitest/browser-playwright`・`playwright`（`@playwright/test` と同じ版。ブラウザを共用する）を catalog と admin-ui の devDependencies に足し、admin-ui の `vitest` も devDependencies に入れた。Storybook のドキュメントの手動の手順に従い、`packages/admin-ui/vitest.config.ts` に、管理画面の `vite.config.ts` を土台にした `storybook` のプロジェクト（`storybookTest` のプラグインと、Chromium を headless で使うブラウザのモード）を置いた。ルートの `vitest.config.mts`（`verify` が流す）には入れないので、`verify` のテストは今までどおり node と workerd だけ。admin-ui に `test:ui`（`vitest run`）、ルートに `pnpm test:ui` を足し、CI に `ui` のジョブを足した（CI ではまだ動かしていない）。`.storybook/preview.ts` の `a11y.test` を `"error"` にし、a11y の違反でテストを落とすようにした。最初に流したところ、削除のボタン（`destructive`。薄い赤の背景に赤い文字）のコントラストが 4.0 と 3.82 で WCAG の 4.5:1 に届かず、ボタンと確認のダイアログの 3 つのストーリーが落ちたので、テーマのライトの `--destructive` を shadcn/ui の初期値（Tailwind の red-600）から 1 段暗い red-700 にした（エラーの文言と入力欄の赤い枠も同じ色で濃くなる）。これで 14 ファイル・34 のストーリーがすべて通る。lockfile には `@vitest/browser` と `@vitest/ui` も間接的に入る。失敗したときのスクリーンショット（`__screenshots__/`）は `.gitignore` に足し、CI では失敗したときに 7 日残す
  > メモ: a11y のチェックはライトの色でだけ流れている。ダークモードを入れるときは、`.dark` の色（`--destructive` を含む）も同じチェックで確かめる
- [x] 管理画面のコンポーネントには、隣にストーリーを置く（表示と操作のテストを兼ねる。[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  > 対応: 今ある部品（`src/shared/ui` の 14 個）には、すべて隣にストーリーがあり、`pnpm test:ui` で表示と a11y を確かめている。この先のコンポーネントでも守れるように、`scripts/check-boundaries.sh` に、`src/shared/ui` と `src/features` の `*.tsx`（テストの `*.test.tsx` を除く）の隣に `*.stories.tsx` があるかのチェックを足した（対象が 0 件のときも落とし、部品の置き場所を移したときに素通りしないようにした。`verify` で流れる。ルートと入口は画面を組み立てるだけなので対象にせず、E2E で確かめる）。ストーリーを外すとチェックが落ちることを確かめた
- [x] `temporal-polyfill` を catalog に追加し、ネイティブの Temporal がないときだけ `import("temporal-polyfill/global")` で読み込む（[ADR 0005](docs/decisions/0005-temporal-polyfill.md)）
  > 対応: `temporal-polyfill`（^1.0.9）を catalog と admin-ui の dependencies に足した。読み込みは ADR 0017 の置き場所どおり `src/shared/infrastructure/temporal.ts` の `ensureTemporal()` に置き、入口の `src/app/main.tsx` で `await` してから、本体（`src/app/bootstrap.tsx`。描画の処理を移した）を動的に import する（グローバルに `Temporal` がなければ `import("temporal-polyfill/global")`）。本体を静的に import すると、ESM ではそのモジュールのトップレベルのコードが polyfill より先に動いてしまうため、入口を分けた（本体のファイルを取る往復が 1 回増える）。polyfill 自体もネイティブがあれば何もしない作り。polyfill か本体のファイルを取れなかったとき（回線が切れた、デプロイで古いファイルが消えたなど）は、React を描画する前なので、DOM で直接「読み込めませんでした」と再読み込みのボタンを出す（何もしないと画面が真っ白になる）。単体テストで、ネイティブがあれば読み込まないこと・なければ読み込みを待つこと・既定の読み込みが失敗せずネイティブを上書きしないことを確かめ、E2E で、Temporal を消したブラウザでは polyfill を読み込んでから画面が出てグローバルの `Temporal` が使えること、ネイティブがあれば polyfill を読み込まないこと、polyfill を取れないと再読み込みを促す表示が出ることを確かめた（polyfill の URL は開発サーバーと本番のビルドの両方の名前に当たるようにした）。本番のビルドでは polyfill が別のファイル（gzip で約 19.5 KB）に分かれ、ネイティブのあるブラウザではダウンロードされない。`tsconfig.json` の「polyfill を入れるまで Temporal を使わない」のコメントを直した
  > 外す条件: iOS Safari が Temporal にネイティブ対応したら、polyfill を外す
- [x] 依存のルールを oxlint の `no-restricted-imports`（ディレクトリごとの overrides）で守る。`features` 同士の import、`features/xxx/index.ts` を通さない import、`@kiji/core/admin`・`@kiji/core/public` の import を禁止する。`@kiji/api-admin` は `import type` だけを許す（値の import だとサーバーのコードがバンドルに入る）。表しきれないものは `scripts/check-boundaries.sh` に足す（[ADR 0017](docs/decisions/0017-frontend-structure.md)）
  > 対応: `.oxlintrc.json` に、`packages/admin-ui/src` のディレクトリごとの `overrides` で `no-restricted-imports` を足した。管理画面の全体で `@kiji/core/admin`・`@kiji/core/public` と、`@kiji/api-admin` の値の import（`allowTypeImports` で `import type` だけを許す）を禁止し、`@/features/xxx/...`（公開口の `index.ts` を通さない import）を禁止する。`features` では `@/features/...` をすべて禁止する（同じ機能の中は相対パスで import する）。`overrides` は同じ規則を足し合わせずに置き換えるので、`features` の設定にも全体の禁止を入れている。`allowTypeImports` は `import { type AdminApp } from ...` も通し、`verbatimModuleSyntax` のもとでは副作用だけの import が残るので、`typescript/no-import-type-side-effects` も有効にした。相対パスで別の機能を import するもの（`../other/...`）は oxlint の設定で表せないので、`scripts/check-boundaries.sh` で import 先のディレクトリを解決し、機能の外を指していれば落とす（1 行に import が 2 つあってもすべて見る）。どちらも、違反するファイルを一時的に置いて、検出されること（公開口と `import type` は通ること）を確かめた。`features` のディレクトリはまだないので、今のコードでは何も検出されない
  > メモ: ADR 0017 の依存の表のうち、このタスクで禁止したのは上の 4 つだけ。表の「許可」の行から読み取れるほかの向き（`features` → `app`・`routes`、`data` → `features`・`shared/ui`・`shared/lib` など、`shared` → `app`・`routes`・`features`・`data`）を禁止するかは、表の読み方で答えが分かれるので、人間に確かめてから足す（`data` と `shared` の相対パスの import も同じチェックに含める）。表の「`@kiji/core` → React・`data` 禁止」を確かめる仕組みもまだない
- [x] QueryClient の共通の処理で 401 を受けてページを読み込み直す。エラーの `code` から画面の文言への変換を `shared/lib` に 1 か所で持つ（[ADR 0017](docs/decisions/0017-frontend-structure.md)）
  > 対応: 管理 API のエラーの応答を表す `ApiError`（ステータス・`code`・`message`・`details`）と、成功しなかった応答から作る `apiErrorFrom()` を `src/shared/lib/api-error.ts` に置いた（本文が管理 API のエラーの形でなければ、`code` を持たずステータスだけを持つ）。API を呼ぶ関数（`data/`）は、これを投げる約束にする。`src/app/query-client.ts` の `QueryCache`・`MutationCache` の `onError` で、取得でも保存でも 401 を受けたらページを読み込み直す。Access の設定のミスなどで読み込み直しても 401 が続くと止まらなくなるので、読み込み直した時刻を `sessionStorage` に残し、30 秒以内にはもう一度は読み込み直さない（`src/shared/infrastructure/reload-for-login.ts`。そのときは画面がエラーを表示する。ストレージが使えない環境でも、止まらなくなるのを防げないので読み込み直さない）。4xx はやり直しても結果が変わらないので取得のやり直し（`retry`）をせず、通信の失敗・5xx・408・429 だけ既定の 3 回までやり直す。通信の失敗は、API を呼ぶ関数が fetch の失敗を `NetworkError` に包んで知らせる約束にした（fetch の `TypeError` はプログラムの不具合でも起きるので、そのままでは見分けない）。エラーから画面の文言への変換は `src/shared/lib/error-message.ts` の `errorMessage()` 1 か所にまとめ、ADR 0015 の表の `code` から決め、表にない `code` はステータスから（403 の `code` はまだ決まっていないので、ステータスで「権限がありません」）、通信の失敗（`TypeError`）は「通信できませんでした」、それ以外は一般的な文言にする。どれも単体テストを書いた。API を呼ぶ関数と画面はまだないので、使うのは最初のルートと画面を作るとき
  > メモ: Access のセッションが Worker より前で切れたときは、fetch が Access のログイン画面へのリダイレクトを受けて失敗し、401 ではなく通信の失敗（`TypeError`）になるかもしれない。最初の画面を作るときに、実際の Access で確かめる
- [x] UI 文言は、i18n のライブラリを決めるまで、機能ごとの `messages.ts` に日本語で集める（[ADR 0017](docs/decisions/0017-frontend-structure.md)）
  > 対応: ADR 0018 の「自作の小さな仕組み」として `src/shared/lib/i18n.ts` を作った（人間の指示で、ライブラリを使わずにロケールごとの辞書を型で確かめるやり方を参考にした）。機能ごとの `messages.ts` に `defineMessages({ ja: { … } })` で辞書を書き、画面では `useMessages(messages)`（React の外では `messagesFor`）で引いて、プロパティで参照する（文字列のキーの `t()` は使わない）。キーはネストしてよい。既定のロケール（日本語）の辞書が形を決め、ほかのロケールの辞書はキーに過不足があると型エラーになる（英語を足したロケールの一覧で、不足・余分・食い違い・欠け・存在しないキーが型エラーになることを `i18n.test.ts` の `@ts-expect-error` で確かめる）。空の文言は型で防げないので、`i18n.test.ts` で `import.meta.glob` で集めたすべての `*messages.ts` を、ロケールごとに確かめる。文言を移したのは、エラーの文言（`shared/lib/messages.ts`）、ダイアログとトーストの読み上げ・ボタン（`shared/ui/messages.ts`）、404 とダッシュボードの見出し（`routes/-messages.ts`。先頭の `-` で TanStack Router のルートから外す）、起動の失敗の表示（`app/messages.ts`）。製品名の「kiji」と、開発者向けの例外の文言は辞書に入れない。変数の埋め込み・複数形・日付や数値の書式と、ロケールの決め方（localStorage・ブラウザの言語）は、Phase 2「管理画面の UI 文言を i18n 化する」で決める
- [x] ルートが増えたら、`pnpm verify` に `routeTree.gen.ts` を生成し直して差分がないことを確かめるチェックを足すか検討する（vitest と型チェックはルーターのプラグインを通らないので、`vite` を動かさずにルートを足すと、古いルートの一覧のまま通ってしまう）
  > 対応: ルートが増える前に足した（今のルートは 2 つだが、次の認証のタスクからルートを足し始めるので、古い一覧のまま通る心配は今からある。チェックは 1 秒かからない）。`packages/admin-ui/scripts/check-route-tree.ts` が、Vite の開発サーバーを起動してすぐ止め（ルーターのプラグインが起動時に一覧を生成する。ファイルを書き出すビルドはしない）、生成し直した一覧が元と違えば失敗にする。生成し直した一覧はそのまま残すので、差分を確かめて変更に含めればよい。`pnpm --filter @kiji/admin-ui check:route-tree` で動き、`verify` の「route tree (admin-ui)」として流れる（CI の verify のジョブでも流れる）。Node 26 は型を取り除いて `.ts` をそのまま実行できるので、新しい依存は足していない（型チェックの対象に `scripts/*.ts` を足した）。一覧の末尾を書き換えたとき、ルートのファイルを足したとき、消したときに失敗し、生成し直したあとは通ることを確かめた。プラグインの更新で生成のタイミングが変わると黙って通るようになるので、起動の前に一覧を空にしておき、生成されなければ元に戻して失敗にする（プラグインのない設定で起動して確かめた）

### 管理系の認証

- [ ] Cloudflare Access で `admin.<domain>` 全体を保護する
  > BLOCKED: 人間の判断待ち: Cloudflare のダッシュボードでの本番の設定（Access アプリの作成）なので人間が行う。作ったら、`apps/admin-worker/wrangler.jsonc` の `ACCESS_TEAM_DOMAIN`・`ACCESS_AUD` を実際の値に置き換える（置き換えるまで、本番の管理 API は 401 か 500 になり、素通りはしない）
- [x] admin-worker で `workers_dev: false`、`preview_urls: false` を設定する
  > 対応: admin-worker を作ったとき（da95348）に `apps/admin-worker/wrangler.jsonc` に設定済みだった（public-worker も同じ）。チェックが付いていなかったので、2026-12-26 に確かめて付けた
- [x] Worker 側で `Cf-Access-Jwt-Assertion` を検証する（`Auth` アダプタ経由）
  > 対応: Phase 0 で実装済みだった（[ADR 0009](docs/decisions/0009-access-jwt-verification.md)）。`packages/adapter-cloudflare/src/access-auth.ts` の `createAccessAuth`（`jose` で RS256・`iss`・`aud`・`exp` を確かめ、`sub` と `email` を返す。不正な JWT は 401、公開鍵を取れない障害は 500）と、ローカル開発でだけ通す `withLocalDevAuth`（`KIJI_DEV_AUTH=1` かつ localhost）を、`apps/admin-worker/src/adapters.ts` で組み合わせ、`packages/api-admin/src/app.ts` のミドルウェアがすべてのルートで呼ぶ。単体テストと workerd のテストがある。チェックが付いていなかったので、2026-12-26 に確かめて付けた
- [x] 管理画面: 管理 API から 401 を受けたら、ページを読み込み直して Access のログインに戻す（[ADR 0015](docs/decisions/0015-admin-api.md)）
  > 対応: 「管理画面の基盤」の QueryClient のタスク（68cdc0b）で実装した（`src/app/query-client.ts` と `src/shared/infrastructure/reload-for-login.ts`）。実際の Access で確かめることは、そのタスクのメモに残してある
- [x] 初めてアクセスした編集者を `editors` に登録する（`auth_id` で引き、なければ作る。MVP の役割は `admin`。[ADR 0011](docs/decisions/0011-domain-model.md)、[ADR 0020](docs/decisions/0020-permissions.md)）。ローカル開発用の `Auth` が返す編集者も同じように登録される。すでにいれば、`email` が変わっていたら更新する（作成者・更新者の表示が古くならないように）
  > メモ: `Auth` アダプタの `Editor.id` は認証基盤の ID（`sub`）で、`editors.id`（UUID v7。作成者・更新者の列が参照する）とは別の値。このままだとサービスが `sub` を `created_by` に入れてしまいやすく、`Editor` という名前の型も 2 つになる。着手するときに、アダプタの戻り値を `{ authId, email }` のような別の名前にし、管理 API のコンテキストには DB で登録・取得した編集者（`id`・`role` を持つ）を載せる形を検討する。アダプタのインターフェースの変更なので、必要なら ADR で提案する
  > 決定: [ADR 0025](docs/decisions/0025-editor-registration.md)（2026-12-26 に人間が会話で決定。アダプタの戻り値を `AuthIdentity { authId, email }` にし、`Editor` は DB の編集者を指す。管理 API の認証のミドルウェアで、リクエストのたびに引き、なければ登録する。同時の初回は `INSERT ... ON CONFLICT(auth_id) DO NOTHING` のあとで引き直す）
  > 対応: ADR 0025 のとおりに作った。`Auth` は `AuthIdentity { authId, email }` を返す（`createAccessAuth` は `sub` を `authId` に、`withLocalDevAuth` は `local-dev` を返す）。DB の編集者 `Editor`（`id`・`authId`・`email`・`role`・`createdAt`）を `core/domain/editor.ts` に置き、編集者のリポジトリ（`findByAuthId`・`insertIfAbsent`・`updateEmail`）を `Repositories` に足して、`packages/db/src/editor-repository.ts` で Drizzle で実装した（`insertIfAbsent` は `auth_id` の衝突だけを無視し、`id` の衝突は失敗にする）。サービス `resolveEditor`（`core/application`）が、引いていなければ登録して引き直し（MVP の役割は `admin`）、メールアドレスが変わっていれば更新する（書き込むのはこの 2 つのときだけ）。管理 API の認証のミドルウェアがリクエストのたびにこれを呼び、コンテキストの `editor` に DB の編集者を載せる。リポジトリのテストは `repository-suite.ts`（`@kiji/db/testing/repositories`）にまとめ、libSQL（`repositories.test.ts`）と D1（`adapter-cloudflare` の `repositories.workerd.test.ts`）の両方で流す（同時の登録で 1 人になること、`id` の衝突は失敗することを含む）。サービスは管理 API のリクエスト単位のテスト（`app.test.ts`）で、初回の登録、2 回目は作り直さないこと、メールアドレスの更新と、同じなら書き込まないこと、同時の初回で同じ編集者になること、別の人は別の編集者になることを確かめた。admin-worker の workerd のテストにもマイグレーションを渡して当て、ローカル開発用の `Auth` の人が D1 の `editors` に登録されることを確かめた（Node 上のテストは D1 のリポジトリだけをメモリ上の偽物に差し替えた）。`Repositories` が空でなくなったので空の型の lint の除外を外し、公開用のアダプタを管理 API に渡すと型エラーになることを `core/src/domain/adapters/index.test.ts` で確かめる（`repositories.ts` のコメントにあった「`Adapters` を `PublicAdapters` に代入できてしまう」向きは、型の上では今後も防げないので、コメントを直した）
  > メモ: ローカルの開発サーバー（`pnpm dev`）で `KIJI_DEV_AUTH=1` にしていると、管理 API はローカルの D1 の `editors` を引く。マイグレーションを当てていない D1 では 500 になるので、`pnpm db:migrate:local` を先に流す（README に書いてある手順のまま）
- [x] `GET /api/me`: ログイン中の編集者と、その役割・できる操作の一覧を返す（`can()` を操作ごとに呼んで作る。[ADR 0015](docs/decisions/0015-admin-api.md)、[ADR 0020](docs/decisions/0020-permissions.md)）
  > 決定: [ADR 0025](docs/decisions/0025-editor-registration.md)（コンテキストに DB の編集者が載るので、それを返す）
  > 対応: `packages/api-admin/src/routes/me.ts` に置いた。本文は `{ id, email, role, actions }`（ADR 0015 で項目の細部は実装に任されている）。認証基盤の ID（`authId`）は画面で使わないので返さない。`actions` は `core/application/get-me.ts` の `getMe` が、サービスと同じ `can()` を操作ごとに呼んで作る（画面の出し分けとサーバーの判断がずれないように）。自分の情報を読むだけなので、このルートでは `can()` で拒否しない。ルートが増えるので `routes/` に分け、コンテキストの型 `AdminEnv` を `src/env.ts` に移した。`createAdminApp` は `.route()` でつないだ戻り値を返すので、`AdminApp` の型にルートが載る（Hono の `testClient` で `client.api.me.$get()` と型付きで呼べることを確かめた。下の `hc` のタスクはこれで進められる）。リクエスト単位のテストで、管理者はすべての操作、`viewer` は空になること、認証できなければ 401 になることを確かめた
- [x] `admin-ui` の依存に `hono` を足し、`api-admin` の `AdminApp` の型（`import type`）から `hc` のクライアントを `shared/infrastructure` で作る（[ADR 0017](docs/decisions/0017-frontend-structure.md)）
  > メモ: 「管理画面の基盤」から移した。今の `AdminApp` には認証のミドルウェアしかなくルートが 1 つもないので、`hc<AdminApp>` のクライアントの型が `unknown` になり、管理画面から何も呼べない（試して確かめた。型が `unknown` のままではテストも書けず、Knip にも未使用と報告される）。最初のルート（`GET /api/me`）を足すときに、`hono` と `@kiji/api-admin`（`import type` だけなので devDependencies）を admin-ui に足して作り、そのルートを呼ぶテストを書く
  > メモ: `GET /api/me` が `AdminApp` に載ったので、型が `unknown` になる問題はなくなり、このタスクを進められる
  > 対応: `hono` を admin-ui の dependencies に、`@kiji/api-admin`（`import type` だけ）を devDependencies に足した（どちらも catalog・workspace の指定）。`src/shared/infrastructure/admin-api.ts` の `createAdminApiClient()` が `hc<AdminApp>("/")` を作る（管理画面と管理 API は同じホストなのでパスだけで呼ぶ）。自前の `fetch` で、成功しなかった応答を `ApiError` にして投げ、届かなかったときは `NetworkError` に包む。これまでは API を呼ぶ関数（`data/`）ごとの約束にしていたが、確かめ忘れがないようにクライアントの 1 か所にまとめ、`api-error.ts`・`error-message.ts` のコメントも直した。TanStack Query が取り消したリクエストは通信の失敗ではないので包まない（`AbortError` のほか、`abort(reason)` の理由で失敗したときも、`signal` を見て包まない）。ブラウザの `fetch` は `this` が外れると落ちるので、関数で包んで呼ぶ。テストで、`GET /api/me` を `/api/me` に送って `AdminApp` から引いた型の本文を返すこと、401 の本文が `code` 付きの `ApiError`（`isUnauthenticated` が true）になること、`TypeError` が `NetworkError` になること、`AbortController` で取り消すと理由をそのまま投げること、`AbortError` もそのまま投げることを確かめた。クライアントを使う関数（`data/` の `queryOptions`）は、最初の画面を作るときに足す
- [x] オフラインのときに、取得が「読み込み中」のまま止まって見えないようにする。TanStack Query は既定（`networkMode: "online"`）だと、オフラインでは取得を始めずに待つので、`error` が出ない。`src/app/query-client.ts` で全画面の既定を変えるか（`"always"` にすると `NetworkError` になるが、回線が戻ったときの自動の取り直しは明示が要る）、待っている状態（`fetchStatus: "paused"`）を画面に出すかを決める
  > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）:
  >
  > - まだ取れていないときは、すぐに「オフラインのため、読み込めません。つながると自動で読み込みます。」と出し、つながったら自動で読み込む
  > - 前に取った内容があるときは、何も足さずにそのまま見せる
  > - 保存・公開・削除などは、すぐに失敗にして理由を出し、つながったあとで勝手に送らない
  > - まだ開いていない画面への移動は、下の別のタスクにする
  >
  > 対応: 読み込み中の表示を `shared/ui/loading-message.tsx` にまとめ、TanStack Query と同じ `onlineManager` を見て文言を変える。取得の既定（`networkMode: "online"`）は変えていない。保存などは `query-client.ts` の既定を `networkMode: "always"` にし、操作ごとの指定は消した。記事の編集と作成の画面は、前に取った古い内容では編集を始めない（保存で必ず競合する）ので、前に開いた記事でも、オフラインなら読み込めないと出す
- [x] 管理画面: 競合などで断られたあと、最新の内容を取り直している間に回線が切れると、つながるまで失敗の理由が出ない（コレクションの更新・削除、フィールドの保存、メディアの削除の `onError` が、取り直しの終わりを待つため。前からの挙動。コードを読んで見つけた）
  > 対応: 4 つの操作すべてで再現した（`e2e/lost-connection.spec.ts`）。取り直しを待つのを、オフラインになるまでにした（`shared/lib/until-offline.ts`）。止まった取り直しは残り、つながると最新の内容になる。つながっている間は、これまでどおり取り直しを終えてから理由を見せる。最新になる前にやり直しても、更新は版で、削除は ID や使用中かどうかで API が断るので、ほかの人の変更は上書きしない
- [x] 管理画面: オフラインのときに、まだ開いていない画面に移ると、画面のプログラムを読み込めずにブラウザのエラーページになる（2026-12-28 に開発サーバーと Chromium で確認。本番のビルドでは未確認）。どう見せるかは人間に聞いて決める
  > 原因: 画面のプログラムを画面ごとに分けていて、取れないと TanStack Router がページごと読み込み直す（デプロイで古いファイルが消えたときのための動き）。本番のビルドでも起きることを確かめた
  > 決定（人間が決定済み: 2026-12-28）:
  >
  > - 画面ごとに分けるのをやめ、最初に全部読み込む（圧縮後で約 233 KB → 約 288 KB）。オフラインでもまだ開いていない画面に移れ、「オフラインのため、読み込めません。…」と出る
  > - 画面を分けて読むことでしか起きない場面の e2e を 14 件消し、1 件を書き換える。一覧は下
  >
  > 対応: `packages/admin-ui/vite.config.ts` の `autoCodeSplitting` を `false` にした。**大きな機能（リッチテキストなど）を足すときに画面をまた分けるなら、オフラインの扱いを決め直し、消したテストを戻す**（消したコミットの差分から戻せる）
  >
  > - 消した（`contents.spec.ts`、12 件）
  >   - 移動を選び、移動先を読み込んでいる間に作り終えても、編集の画面に引き戻さない。読み込み中に戻れば、編集の画面に移る（離れたあとで作り終える場面は、画面を分けなくても起きるので、読み込みを止めない「作成を送っている間に離れたら、そのあとで作り終えても、編集の画面に引き戻さない」として残した）
  >   - 移動を選び、移動先を読み込んでいる間に「戻る」を押したら、聞かずに入力を残して戻り、次に離れるときはまた確認する
  >   - 移動先を読み込んでいる間に、別のリンクで出た確認で残ったら、先に選んだ移動も取り消して編集の画面に残す
  >   - 「戻る」で移動を選び、移動先を読み込んでいる間に、別のリンク／「進む」／続けて別のリンクへの移動も選んだあとのリンクで出た確認で残ったら、編集の画面に残す（3 件）
  >   - 変更がなくて確認なしで 1 つ／2 つ戻り、続けてリンクで離れても、読み込み中に入力してから出た確認で残ったら、編集の画面に残す（2 件）
  >   - 作成を送っている間に移動を選び、読み込み中に出た確認で残ったら、作り終えてから編集の画面に移り、戻ると作成の前の画面に着く
  >   - 「戻る」で移動を選び、移動先を読み込んでいる間に「進む」を押したら、聞かずに入力を残して戻る
  >   - 移動先を読み込んでいる間に出た確認に答えずに「戻る」を押したら、確認を閉じ、作り終えていれば編集の画面に移る
  >   - 作成を送っている間に移動を選び、読み込み中に「戻る」を押したら、聞かずに戻り、作り終えたら編集の画面に移る
  > - 消した（`api-keys.spec.ts`、2 件）
  >   - 離れると答えたあと、移る前に発行できても、値を表示できないことを伝える
  >   - 発行の前に始めた移動が、値を見せている間に終わったら、値を失ったことを伝える
  > - 書き換えた（`contents.spec.ts`、1 件）: 保存を待つ確認が出ている間に保存が済み、もう一度「戻る」を押したら、確認を残さずに移る（読み込みを止める部分だけを外した）
- [x] 管理画面: 移動先を読み込んでいる間のための処理を整理する。画面ごとに分けて読むのをやめたので、多くが使われなくなった（`-LeaveGuard.tsx` の、読み込み中に戻る・残るときの処理など）。画面を分けなくても要るものがあるので、確かめてから消す（確認中に「進む」で戻ってから移動を選んだときの待ちや、API キーの画面の `leavingRef` など）。e2e の `contents.spec.ts` の `holdCollectionsScreen` も、もう何も止めない（使っているテスト「移動を選び、移動先を読み込んでいる間に消し終えても、一覧に引き戻さない」は通るので残した）
  > 対応: 利用者から見える挙動は変えていない（消した処理が効く場面は、離れると答えてから画面が切り替わるまでの一瞬にだけ残る。その間に「進む」などを押すと URL と表示がずれうるが、人の操作ではまず届かないとみなした）。画面をまた分けるときは、消した処理も、上のタスクで消したテストと一緒に戻す
  >
  > - 消した（`-LeaveGuard.tsx`）: 読み込み中に戻ってきたときに聞かない判定、読み込み中に出た確認で残ったときの移動の取り消し、そのための履歴の上書きの記録
  > - 残した（`-LeaveGuard.tsx` の `leavingRef`）: 離れると決めてから画面が切り替わるまでの一瞬に、作成や削除が済んでも引き戻さないため。一瞬なので e2e では確かめられず、外してもテストは落ちない
  > - 残した（API キーの画面の `leavingRef` と `isLeaving`）: 値を見せている間に、確認で離れると答えたときは「値を失った」と伝えないため
  > - e2e: 何も止めなくなっていた `holdCollectionsScreen` を消し、使っていたテストを「削除を送っている間に離れたら、そのあとで消し終えても、一覧に引き戻さない」に改名した。確かめる内容は減らしていない
- [x] 管理画面: 画面の描画に失敗したときに、TanStack Router の英語の「Something went wrong!」が出る。日本語のエラー画面を作る（人間が決定済み: 2026-12-28。別のタスクにする）。何を見せるかは人間に聞いて決める
  > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）:
  >
  > - ヘッダーのメニューは残し、画面の中身だけをエラーの表示にする。ヘッダーの描画に失敗したときだけ、同じ文言をページ全体に出す
  > - 「画面を表示できませんでした」「再読み込みしても直らないときは、管理者に連絡してください。入力中の内容があった場合は、残っていません。」と、ページごと読み込み直す「再読み込み」のボタンを出す
  > - 例外の内容は画面に出さず、開発者ツールにだけ残す
  >
  > 対応: 表示は `shared/ui/error-screen.tsx`。ルーターの `defaultErrorComponent` と、`__root.tsx` の `errorComponent` で使う

### スキーマ管理

- [x] コレクション CRUD API（`/api/collections`・`/api/collections/:collection`。更新は `PATCH` で `version` を送る。[ADR 0015](docs/decisions/0015-admin-api.md)）
  > メモ: 1 コミットに収まらないので、下のサブタスクに分けた（2026-12-26）。前提になる「フィールド定義の Valibot スキーマ」のタスクは、最初のサブタスクに組み込んだ
  - [x] フィールド定義の Valibot スキーマ（フィールド種別ごと）と、コレクション名の検証を `core/domain` に置く。フィールドは 8 種類（テキスト・テキストエリア・数値・日付・日時・セレクト・真偽値・画像）と、それぞれの設定（[ADR 0011](docs/decisions/0011-domain-model.md) の論点 3、[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）、すべての種類に共通の ID・表示名・必須・説明文。コレクション名の規則と予約語（`media`）、フィールドの ID の予約語（システムの項目）も、ここで `core` に 1 か所で持つ（[ADR 0016](docs/decisions/0016-public-api.md)）。JSON の形（種類の識別子・設定のキー名）は、ADR の表から実装の細部として決める（[ADR 0015](docs/decisions/0015-admin-api.md) で項目の細部は実装に任されている）
    > メモ: `valibot`・`@hono/standard-validator` は、使うコードがなくなったので依存と catalog から一度外した（Phase 0「現行コードの整理」）。最初に使うパッケージで catalog に入れ直す（ADR 0001）。`valibot` は admin-ui のために catalog に戻してあるので、`core` の依存に足すだけでよい
    > 対応: `valibot` を `core` の dependencies に足した。`core/domain/field.ts` に、種類ごとの定義を `type` で見分ける `fieldSchema`（`v.variant`）と、一覧の `fieldsSchema`（ID の重なりを許さない。0 個はよい）、`fieldIdSchema` を置いた。JSON の形は次のとおり（実装の細部として決めた）。共通は `id`・`label`（前後の空白を取り、空は不可）・`required`・`description`（省略すると空文字）。種類の識別子は `text`・`textarea`・`number`・`date`・`datetime`・`select`・`boolean`・`image`。設定は、テキストとテキストエリアが `maxLength`（1 以上の整数。省略で上限なし）、数値が `min`・`max`（有限の数。`min` ≤ `max`。`integer` のときは整数）と `integer`（省略で `false`）、セレクトが `options`（文字列の配列。1 個以上、重なりと空白だけは不可）、真偽値が `default`（省略で `false`。あとで [ADR 0027](docs/decisions/0027-optional-boolean-default.md) で、必須のときだけ持ち、省略できない形に変えた）。種類に合わない設定や知らない項目は受け付けない（`strictObject`）。フィールドの ID は、サイトのコードでプロパティとして書けるように英字で始まり英字・数字・`_` だけ（camelCase を許す）。予約語は公開 API の 1 件の応答に並ぶシステムの項目（`id`・`slug`・`locale`・`createdAt`・`updatedAt`・`publishedAt`・`revisedAt`）。`constructor` などの `Object.prototype` のプロパティ名も、値のない記事で `data[field.id]` がプロトタイプの関数を返して取り違えやすいので弾く（ID はあとから変えられないので、最初から厳しくしておく）。`core/domain/collection-name.ts` に `collectionNameSchema`（英小文字で始まり英小文字・数字・`-`・`_` だけ、予約語 `media`）を置いた。長さや個数の上限（名前と ID は 64 文字、表示名は 100 文字、説明文は 500 文字、選択肢とフィールドは 100 個）は ADR になく、実装の細部として決めた。どれも `@kiji/core` から export し、単体テストを書いた。エラーの文言は Valibot の既定（英語）のままで、画面の日本語はフォームで入力の検証に使うとき（上のメモ）に決める
    > メモ: 必須のフィールドを足すときの既定値（ADR 0011 の論点 5）は、フィールドの定義ではなく変更のリクエストに持たせるか、定義に持たせるかを、論点 5 のタスクで決める
  - [x] コレクションのモデル（`Collection`）とリポジトリ（一覧・名前で引く・作成・`version` 付きの更新・削除）。読むときに `fields` を検証し、壊れた値をサービスに渡さない（[ADR 0013](docs/decisions/0013-backend-structure.md)）。名前の重なりは `name_taken`、版の食い違いは `version_conflict` を返す。libSQL と D1 の両方でテストする
    > 対応: `core/domain/collection.ts` に `Collection`（`id`・`name`・`label`・`kind`・`fields`・`version`・`createdAt`・`updatedAt`）と、更新で変えられるものだけを持つ `CollectionChanges`（名前・表示名・フィールド定義・更新日時。形式は型の上でも渡せない）を置き、`collectionKinds` を db から core に移した（マイグレーションの差分は出ないことを `pnpm db:generate` で確かめた）。リポジトリ（`list`・`findByName`・`insert`・`update`・`delete`）を `packages/db/src/collection-repository.ts` で実装した。`insert` は版を受け取らず、必ず 1 で作る。`update` は版を「読んだ版 + 1」にして食い違いをトリガーで弾き（`version_conflict`）、名前の重なりは `name_taken`、行がなければ `not_found` を返す。一意制約の違反は、楽観ロックと同じく `cause` をたどって見分ける `isUniqueViolation`（`unique-violation.ts`。名前の先頭が同じ別の列や、複数の列の制約の違反は取り違えない）を足した。読むときに `fieldsSchema` で検証し、壊れていれば例外にする（そのために db の依存に `valibot` を足した）。一覧は作った順。削除は 1 つの文で、コンテンツは外部キーの CASCADE で消える（制約のテストで確かめ済み）。リポジトリのテストを `repository-suite.ts` に足して libSQL と D1 の両方で流し、壊れた `fields` を例外にすることは、行を直接書き換えて libSQL でだけ確かめる
  - [x] API の一覧・作成・取得（`GET /api/collections`・`POST /api/collections`・`GET /api/collections/:collection`）。入力は Valibot で検証する（`@hono/standard-validator` を catalog に戻す）。サービスは最初に `can()` を呼び、拒否したら 403 にする（「バックエンドの基盤」の `can()` のタスクの仕組みとテストの形を、ここで作る）
    > 対応: サービスを `core/application/collections.ts`（`listCollections`・`getCollection`・`createCollection`）、ルートを `api-admin/src/routes/collections.ts` に置いた。応答の細部は実装の細部として決めた（ADR 0015）。一覧は `{ collections: [...] }` で、フィールド定義は含めない。作成は 201 で、取得と同じ形（フィールド定義を含む）を返す。日時は保存する形（ミリ秒 3 桁）にそろえる。作成の入力は `core/domain/collection.ts` の `newCollectionSchema`（`name`・`label`・`kind`・`fields`。知らない項目は受け付けない）で、管理画面のフォームでも使える。本文の検証は `api-admin/src/validate-json.ts` の `validateJson()` にまとめた。合わなければ 400 の `invalid_request` にし、`details.issues` に項目の場所（`path`）と理由（`message`）を入れる。JSON として読めない本文も同じ形の 400 にする（Hono に任せるとプレーンテキストになるため）。422 の `validation_failed` は、コンテンツの中身がコレクションのスキーマに合わないときに使う（作成の入力の誤りをすべて 400 にすることは、2026-12-26 に人間が確認した）
  - [x] API の更新（`PATCH`。`version` を送る。表示名・名前・フィールド定義を変えられ、形式・フィールドの ID と種類は変えられない）と削除（`DELETE`。中身ごと）。公開中の記事と食い違う変更の拒否（下の論点 5 のタスク）は、コンテンツを作ってから足す
    > 対応: サービス（`updateCollection`・`deleteCollection`）とルートを、一覧・作成・取得と同じファイルに足した。更新の入力は `core/domain/collection.ts` の `collectionUpdateSchema`。`version` は必須で、ほかは変えるものだけを送る（`fields` は送ったもので全体を置き換える）。形式（`kind`）を送ると、知らない項目として 400 にする。応答は取得と同じ形。版の食い違いは 409 の `version_conflict`、名前の重なりは 409 の `name_taken`。今あるフィールドの種類を変えようとしたら、入力の誤りと同じ 400 の `invalid_request` にして、`details.issues` に場所を入れる（`findFieldTypeChanges`）。フィールドの ID を変えることは「消して足す」のと見分けられず、どちらも許される変更なので、そのまま消して足したものとして扱う（種類の変更を 400 にすることと、ID の変更を API で拒否しないことは、2026-12-26 に人間が確認した）。削除は本文のない 204 で、なければ 404
- [x] 管理画面: コレクション一覧・作成・編集・削除
  > メモ: 1 コミットに収まらないので、下のサブタスクに分けた（2026-12-26）。画面は `/collections` の 1 つで、作成・編集・削除はそこから開くダイアログにする（ADR 0010 の画面の一覧には、表示名と名前を編集する画面のパスがない）。機能は `features/collection-list` にまとめる（[ADR 0017](docs/decisions/0017-frontend-structure.md)）。どのサブタスクも、コンポーネントのストーリーに操作のテストを書き、`pnpm test:ui` でも確かめる（[ADR 0019](docs/decisions/0019-testing-strategy.md)）
  - [x] 1. 一覧。`data/` にコレクションの `queryOptions`（管理 API のクライアントを使う最初のもの）を置き、`/collections` に表示名・名前・形式の表を出す。読み込み中・0 件・取得の失敗の表示も作る。ヘッダーに `/collections` へのリンクを足す
    > 対応: 取得は `src/data/collections.ts` の `collectionsQueryOptions()`。共有のクライアント `adminApi` を `shared/infrastructure/admin-api.ts` に置いた。応答の型は `hc` から引き、`hono/client` の `parseResponse` で成功した応答の型だけを取り出す（失敗はクライアントが先に例外にする）。画面は `features/collection-list` の `CollectionList` で、取得の状態を引数で受け取るだけにし、`useQuery` はルート（`routes/collections/index.tsx`）で呼ぶ。一度取れたあとの取り直しに失敗しても、一覧は消さない。並びは API の順（作った順）。日時は、タイムゾーンの設定の取得がまだないので出していない。行からコレクションを開くリンクは、開く先の画面（コンテンツの一覧・フィールドの定義）を作るときに足す。ヘッダーのリンクから一覧が出ることを E2E（`apps/admin-worker/e2e/collections.spec.ts`。管理 API の応答は差し替える）で確かめた
  - [x] 2. 作成。表示名・名前・形式を入力するダイアログ。フィールドは空で作る（足すのは下の「フィールドの追加・編集・削除・並べ替え」）。検証は `core` の `newCollectionSchema` と同じ規則を使い、欄に出す文言は日本語にする（`core` の文言は英語なので、変換の仕組みをここで作る）。形式を選ぶ欄の部品を `shared/ui/form.tsx` に足す。形式はあとから変えられないことを伝え、`name_taken` は名前の欄に出す
    > 対応: `features/collection-list` に、ダイアログ（`CreateCollectionDialog`）と書き込み（`useCreateCollection`。成功したら一覧を無効にして取り直す）を置き、ルートでつないだ。検証は `@kiji/core` の `newCollectionSchema` の欄ごとのスキーマをそのまま使い（admin-ui の依存に `@kiji/core` を足した）、文言だけを `shared/lib/field-validator.ts` の `fieldValidator()` が issue の種類から日本語にする。規則の中身に触れる文言（使える文字、予約語）は、欄ごとに渡す。文言への変数の埋め込みは `i18n.ts` の `formatMessage()`（`{max}` の形）で行う。形式の欄のために `SelectField` を `shared/ui/form.tsx` に足した。`name_taken` は名前の欄に出し（`setFieldMeta` で送信のエラーとして入れる）、名前を直すと消える。ほかの失敗は入力を残したままダイアログの中に出す。送っている間は閉じられない（失敗の理由を見落とさないため）。成功したら閉じて、トーストで知らせる。途中で閉じたとき（キャンセル・×・Esc・外側のクリック）は、確認なしで入力を捨てる（2026-12-26 に人間が決定。入力が 3 つだけで打ち直しが軽いため。記事の入稿のように入力の多い画面は、作るときに別に決める）
  - [x] 3. 編集。表示名と名前を変えるダイアログ（形式は表示だけ）。名前を変えると古い URL が 404 になることを警告する（下の「コレクションの URL に使う名前は変えられる」も、これで完了にする）。`version_conflict` は、入力を消さずに、読み込み直すよう伝える
    > 対応: `features/collection-list` に `EditCollectionDialog` と `useUpdateCollection` を置き、一覧の行に「編集」のボタンを足した。欄の検証は作成と共有する（`collection-validators.ts`）。送るのは変えたものと、編集を始めたときの版だけ（`collectionChanges()`）。何も変えずに保存を押したら、送らずに閉じる。名前を変えると、変わる前後の URL と、古い URL がすぐ 404 になることを、保存する前に欄の下に出す。保存した内容は、取り直しを待たずに一覧に入れる（続けて編集しても古い版を送らないように）。`version_conflict` は、入力を残したまま、閉じて編集し直すよう伝える。ほかの人が名前を変えたときは、古い名前で引けず `not_found` になるので、そのことも文言に入れる。どちらも、失敗を見せる前に一覧を取り直しておくので、開き直せば最新の内容から始まる。開いている間に一覧が取り直されても、編集中の版は差し替えない（差し替えると、ほかの人の更新に気づかずに上書きしてしまう）
    > メモ: 途中で閉じたときは、作成のダイアログと同じく、確認なしで入力を捨てる（2026-12-26 に人間が決定）
  - [x] 4. 削除。中身ごと消えることを伝え、コレクションの名前を入力させてから消す（下の「コレクションの削除は中身ごと行い…」も、これで完了にする）
    > 対応: `features/collection-list` に `DeleteCollectionDialog`（確認のダイアログ `AlertDialog` を使うので、外側を押しても閉じない）と `useDeleteCollection` を置き、一覧の行に「削除」のボタンを足した。入力した名前が完全に一致しなければ、送らずに欄にエラーを出す（送るときにだけ確かめる）。消したものは、取り直しを待たずに一覧から外す。`not_found` は、ほかの人が名前を変えた場合もあるので成功とは扱わず、編集と同じ文言を出して一覧を取り直す。ほかの失敗は入力を残し、そのままやり直せる。消したあとは押したボタンも消えるので、フォーカスを見出しに移す
- [x] 消したフィールドの ID をコレクションに記録し、同じ ID のフィールドを足せないようにする（DB の列を足す。更新の API で記録と拒否を行う）
  > 決定（人間が決定済み: 2026-12-26）: 消したフィールドの ID は再利用を禁止する。記事の JSON に残った古い値が復活しないようにするため。値が残る記事があるかを調べる方法は、記事の件数に比例して時間がかかるので採らない。DB の列の追加も承認済み
  > 決定（人間が決定済み: 2026-12-26）: 消した ID を足そうとしたら、種類の変更と同じ 400 の `invalid_request` にし、`details.issues` に場所を入れる（新しい `code` は作らない）。消した ID の一覧は、コレクション 1 つの取得の応答に含める
  > 対応: `collections` に `retired_field_ids`（JSON の配列）を足した。更新で `fields` から消えた ID をサーバーが記録する（`findDeletedFieldIds()`。リクエストでは送れない）。応答の項目は `retiredFieldIds` で、作成・更新の応答にも入る（取得と同じ形のため）。一覧の応答には入れない。マイグレーションは、テーブルを作り直さずに列の追加だけで行う（作り直すと楽観ロックのトリガーが消え、コンテンツも消えるおそれがあるため）
- [x] 管理画面: フィールドの追加・編集・削除・並べ替え
  > 決定（人間が決定済み: 2026-12-26）: 追加・編集・削除・並べ替えは、操作のたびにすぐ保存する（まとめて保存しない）。並べ替えは上下のボタンで行い、ドラッグのライブラリは入れない
  > メモ: 既存のフィールドの ID と種類は編集できないようにする。API は種類の変更を拒否するが、ID の変更は「消して足す」と見分けられずに受け付けるので、画面で守る
  > メモ: 1 コミットに収まらないので、下のサブタスクに分けた（2026-12-26）。画面は `/collections/:collection/schema`（ADR 0010）、機能は `features/schema-editor`（[ADR 0017](docs/decisions/0017-frontend-structure.md)）に置く
  - [x] 1. フィールドの定義の画面。コレクション 1 つの `queryOptions` を `data/` に足し、フィールドの表示名・ID・種類・必須かを表で出す。コレクションの一覧の行からリンクで開く
    > 対応: 取得は `collectionQueryOptions(name)`。キーを一覧のキーから始めたので、コレクションの作成・編集・削除で一覧を無効にすると、これも無効になる。画面は `SchemaEditor` で、取得はルート（`routes/collections/$collection/schema.tsx`）で行う。取り直しで `not_found` になったら、前に取れた内容を見せずに「見つからない」と出す（ほかの失敗では残す）。一覧の行のリンクは、機能が URL を知らなくて済むように、ルートから `renderRowLinks` で渡す。種類ごとの設定（最大文字数など）と説明文は表に出していない（3・5 で見せる）。URL の名前がコレクション名の規則に合わなければ、API を呼ばずに「ページが見つかりません」にする（別の API のパスを呼んでしまわないように）。コレクションを削除したら、フィールド定義のキャッシュも消す
  - [x] 2. 追加（任意のフィールドだけ）。種類を選び、ID・表示名・説明文と、種類ごとの設定を入力する。ID と種類はあとから変えられないことを伝える。必須にはできない（必須で足すには既定値が要る。[ADR 0011](docs/decisions/0011-domain-model.md) の論点 5。5 で足す）
    > 決定（人間が決定済み: 2026-12-26）: ほかの人が先に更新していたら、入力を残したまま、もう一度「追加」を押してもらう（最新の定義の最後に足す）
    > 対応: `AddFieldDialog` を置き、`useSaveFields` で最後に足す。欄の値からフィールド定義を作る計算と、欄ごとの誤りの文言は `field-draft.ts` に置いた（規則は `core` の `fieldSchema` のまま）。種類を切り替えると、その種類の設定の欄だけを出す。選択肢は 1 行に 1 つ入力する。今ある ID と前に消した ID は、保存する前に欄で伝える。編集と違い、最後に足すだけでほかの人の変更を上書きしないので、`version_conflict` のあとは最新の定義に足す形で、入力を残したままやり直せる。途中で閉じたときは、作成・編集のダイアログと同じく、確認なしで入力を捨てる。種類ごとの設定も今はまだ変えられないことを案内している（5 で変えられるようにしたら直す）。オン・オフの欄のために `CheckboxField` を `shared/ui/form.tsx` に足した
  - [x] 3. 編集（表示名と説明文だけ）。ID と種類は表示だけにする。必須かどうかと種類ごとの設定は、食い違いの拒否ができてから 5 で変えられるようにする
    > 対応: `EditFieldDialog` と `useSaveFields`（フィールド定義の全体を、コレクションの ID と版と一緒に `PATCH` で送る。追加・並べ替え・削除でも使う）を置いた。送る一覧は `editField()` で作り、変わっていなければ送らずに閉じる。保存した内容は、取り直しを待たずに画面に入れる。`version_conflict` は、入力を残したまま、閉じて編集し直すよう伝える（版は開いたときのものを送り続け、上書きしない）。コレクションがなくなっていたら、画面ごと「見つからない」に変わる（同じ名前の別のコレクションになっていたら、ダイアログの中で伝える）。中身の長いダイアログが画面からはみ出してボタンを押せなくならないように、`shared/ui/dialog.tsx` に高さの上限とスクロールを足した。途中で閉じたときは、コレクションの編集と同じく、確認なしで入力を捨てる。行のボタンから開くダイアログの状態は、コレクションの一覧と共有する（`shared/lib/use-row-dialog.ts`）
  - [x] 4. 並べ替え。上下のボタンで 1 つずつ動かす
    > 対応: 行に上下のボタンを足した。押すたびに、`moveField()` で作った一覧を `useSaveFields` で保存する。保存している間は、次の移動も編集も始められない（古い版を送って自分の更新と競合しないように）。続けて動かせるように、フォーカスは押したボタンに残し、動かした先の位置は読み上げで伝える。ほかの人が先に更新していたら、動かさずに最新の並びを見せ、表の上で伝える
  - [x] 5. 必須かどうかと、種類ごとの設定の変更。必須で足すときは既定値を入力させ、拒否されたら、条件を満たさない公開中の記事の一覧を見せる
    > メモ: 真偽値の既定値は、必須のときだけ `default` に持つと決まった（[ADR 0027](docs/decisions/0027-optional-boolean-default.md)）。任意から必須にするときは `default` を足し、必須から任意にするときは外して送る
    - [x] 5-1. 既存のフィールドの必須・既定値・種類ごとの設定の変更。拒否されたら、条件を満たさない公開中の記事の一覧を見せる
      > 対応: `EditFieldDialog` に、種類ごとの設定の欄（`FieldSettings`。追加のダイアログと共有）と、必須と既定値の欄（`RequiredSettings`）を足した。欄の値と定義の間の変換は `field-draft.ts` にまとめ、触っていない値は元の定義のまま送る（欄の文字列からは戻せない数や、改行を含む選択肢があるため）。断られたら、合わない記事の一覧（`ConflictList`）をダイアログの中に出し、入力を残したまま、記事を別のタブで開いて直せるようにした
      > 決定（人間が決定済み: 2026-12-28）: 断られた記事は新しいタブで開き、ダイアログの入力を残す。既定値を変えるときと必須を外すときは、サイトの表示がすぐ変わることを欄の説明で伝える（確認のダイアログは出さない）。選択肢は 1 つの欄で足す・消す・書き換える・並べ替えることができ、下書きにも影響が出ることを欄の説明に書く。既定値に選んでいる選択肢を消したら、誤りを出して選び直してもらう。真偽値を必須にするときは、オンかオフを必ず選んでもらう。空白だけの既定値は「なし」として保存する。題名のない記事はスラッグ、それもなければ「（題名なし）」と出す。管理 API で必須にした日時は任意に戻せるが、画面から必須には戻せないことを伝える
      > 対応: 日時の入力欄が入ったので、日時も必須にでき、既定値を CMS のタイムゾーンで入力できるようにした（ADR 0033 の論点 4。上の決定のうち、日時を画面から必須に戻せないという制限はなくなった）。日時の欄は `shared/ui/date-time-field.tsx` に移し、記事の編集と共有する。タイムゾーンはダイアログを開くたびに読み直し、閉じるまで変えない
      > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）: タイムゾーンを読み込み中か、読めなかったときは、日時の既定値の欄を出さず、理由と「もう一度読み込む」を出す。ほかの設定は変えて保存でき、元の既定値は残す。任意から必須への変更だけは、既定値を決める機会がないまま必須にならないように、読めるまで保存を止めて理由を出す
    - [x] 5-2. フィールドの追加で、必須と既定値を選べるようにする
      > 対応: 追加のダイアログに、編集と同じ `RequiredSettings` を足した。送る前の確認（途中まで打った日付、タイムゾーンが読めたか）は `default-input.ts` で共有する。種類を変えたら、前の種類の既定値は引き継がない（「abc」が真偽値のオフになるなど、意味が変わるため）。タイムゾーンは、種類を選ぶ前から取り始める。読み込み中の表示は、ほかの画面と同じ `LoadingMessage` を使い、オフラインならそう伝える
      > 決定（人間が決定済み: 2026-12-28。上の 5 と [ADR 0033](docs/decisions/0033-required-field-default.md) の論点 6 の「記事の一覧を見せる」とは違う）: 既定値のない必須のフィールドの追加を断られたときは、記事の一覧を出さず、公開中の記事の件数と足し方を伝える（既定値を決めるか、任意で追加して、公開中のすべての記事に値を入れて公開してから、編集で必須にする。画像は既定値を持てないので、後のほうだけ）。まだないフィールドには、記事の側で値を入れられないため。既存のフィールドの編集では、決定どおり一覧を出す
      > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）: 追加の途中で種類を変えたら、入れてあった既定値は消す（最大文字数や選択肢などの入力は残す）。日時を必須で追加するときは、タイムゾーンを読めるまで追加を止めて理由を出す（任意なら追加できる）
  - [x] 6. 削除。フィールドを消すと公開 API と管理画面に出なくなり、同じ ID を二度と使えないことを伝える（記事の中には値が残るので、「値が消える」とは書かない）
    > 決定（人間が決定済み: 2026-12-26）: 確認のダイアログで「削除する」を押したら消す（ID は入力させない）。ほかの人が先に更新していたら、消さずに理由を伝え、もう一度押してもらう（最新の定義から消す）
    > 対応: 行に「削除」を足し、確認のダイアログ（`DeleteFieldDialog`）で表示名と ID を見せてから消す。送る一覧は `removeField()` で作り、`useSaveFields` で保存する。1 つ除くだけでほかの人の変更を上書きしないので、`version_conflict` のあとは、最新の定義からもう一度消せる。すでに消えていたら、そう伝える。消したあとは押したボタンも消えるので、フォーカスを見出しに移す
  - [x] 7. セレクトの選択肢をあとから追加する。今ある選択肢の削除・変更は 5 で行う
    > 決定（人間が決定済み: 2026-12-26）: 選択肢はあとから増やせるようにする。条件を緩めるだけなので、公開中の記事との食い違いの確認（5 の前提）を待たずに行う
    > 対応: `EditFieldDialog` に、セレクトのときだけ「今の選択肢」（見せるだけ）と「追加する選択肢」（1 行に 1 つ）を足した。足す位置は最後で、今ある選択肢との重複と、合わせた数の上限も保存する前に確かめる。`version_conflict` は、ほかの編集と同じく、開き直して編集し直してもらう。選択肢の欄の扱いは、追加の画面と `select-options.ts` で共有する。足した選択肢を今はまだ変えたり消したりできないことを案内している（5 で直す）
- [x] コレクションの形式（リスト形式・オブジェクト形式）。オブジェクト形式は管理画面で一覧を挟まずに編集画面を開く（[ADR 0010](docs/decisions/0010-overview.md)）。形式は作ったあと変えられない（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > メモ: 作るときに形式を選ぶこと、形式を変えられないこと、管理 API と公開 API の扱い（1 件だけ・スラッグなし）は実装済み（2026-12-27 に確かめた）。
  > 対応: オブジェクト形式は `/collections/:collection` のまま、編集の画面（まだなければ作成の画面）を開く。ルートの `-ObjectContent.tsx` が、一覧の API で 1 件あるかを確かめて出し分け、作り終えたら同じ URL で編集の画面に替える。編集と作成の画面の中身は `-EditContent.tsx`・`-NewContent.tsx` をリスト形式と共通で使う
  > 決定（人間が決定済み: 2026-12-27。ADR にない挙動）: 削除したあとと、戻るリンクは、コレクションの一覧に移る。`/new` と `/:id` の URL を開いたら `/collections/:collection` に移し、消えた記事の ID でも、今ある 1 件か作成の画面を開く。作成の応答が届かなかったとき・すでに作られていたとき・離れたあとで削除に失敗したときの文言は、一覧がないことに合わせて変える
- [x] 管理画面: 編集と作成の画面で、コレクションの取り直しに失敗しても入力を消さない。コレクションの名前の変更などを送っている間に画面へ移り、入力を始めたあとで取り直しに失敗すると、フォームが外れて入力が消える（`-EditContent.tsx` と `-NewContent.tsx` の `isSuccess`）
  > 対応: 編集・作成・オブジェクト形式の画面で、コレクションの名前の変更を使って E2E で再現し、直した。フォームは編集を始めたときの定義と中身で動いていて、途中で取り直したものは使わない。そこで、始めたときのものを画面が持ち続け、フォームを出したらもう取り直さない。取り直さないので、その間に 401 を受けて読み込み直すこともない（401 の扱いは ADR 0030 のまま変えていない）
- [x] コレクションの URL に使う名前は変えられる。変えると古い URL が 404 になることを画面で警告する（[ADR 0011](docs/decisions/0011-domain-model.md)）
- [x] 予約語: コレクション名に `media` を使えないようにし、フィールドの ID にシステムの項目（`id`・`slug`・`createdAt`・`updatedAt`・`publishedAt`・`revisedAt` など）を使えないようにする。一覧は `core` に 1 か所で持つ。コレクション名は英小文字で始まり、英小文字・数字・`-`・`_` だけ（[ADR 0016](docs/decisions/0016-public-api.md)）
  > メモ: 予約語の一覧と名前の規則は `core` に置いた（`collectionNameSchema`・`fieldIdSchema`。上のフィールド定義のサブタスク）。API で弾くのは、作成と更新のサブタスクで行った
- [x] フィールドの ID と種類は作ったあと変えられない（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: 種類の変更は、更新の API で拒否する（上の「API の更新」のサブタスク）。ID を変えると元のフィールドを消して足したことになり、記事の値は引き継がれないので、画面で既存のフィールドの ID と種類を編集できないようにする（「管理画面: フィールドの追加・編集・削除・並べ替え」で行う）
- [x] 公開中の記事と食い違うスキーマの変更を、保存するときに拒否する。必須のフィールドを足すときは既定値を求める。既存のフィールドを必須にする・条件を厳しくするときは、満たさない公開中の記事の一覧を返す（[ADR 0011](docs/decisions/0011-domain-model.md) の論点 5）
  > 対応方針: [ADR 0033](docs/decisions/0033-required-field-default.md)（2026-12-28 に人間が承認。任意から必須への変更は、値のない公開中の記事があれば既定値があっても断る）
  - [x] 1. 必須のフィールドの既定値（`default`）を、画像のほかのすべての種類に広げる。公開 API が値のない記事に補う値、新しい記事の初期値、管理画面の一覧と編集画面の初期値で使う
    > 対応: 既定値が条件を満たすかは、公開するときの検証（`content-data.ts` の `isPublishableValue`）で確かめる。既定値を読むのは `fieldDefault` の 1 か所にまとめ、管理画面も同じ関数を使う。日時の欄の初期値にも使う（日時の欄は、あとから「フィールド種別ごとの入力 UI」で足した）
  - [x] 2. 食い違う変更を 422 の `schema_change_rejected` で拒否し、合わない公開中の記事の先頭 100 件と総件数を返す。確かめている間に記事が公開されても、記事を公開している間にスキーマが変わっても、食い違ったまま保存しない
    > 対応: 新しく付く条件だけを確かめる（`core/domain/schema-change.ts`）。DB では JSON の値を SQL で比べ、文字数を SQL で決められない記事（絵文字があるなど）だけを読んで確かめる（`db/schema-change-conflicts.ts`）。競合は版のトリガーで弾く。スキーマの保存は、まだ確かめていない合わないかもしれない公開中の記事があれば、公開は、コレクションの版が検証したときと違えば、わざとトリガーに弾かせて取り消し、読み直して確かめ直す（マイグレーションは要らない）。本文は、D1 のクエリの結果の上限（50 MB）を超えないように、10 MB か 500 件ごとに分けて読む
    > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）: 確かめ直しが 5 回続けて競合したら、409 の `version_conflict` にする（スキーマの保存も、記事の公開も）。文字列の既定値の長さには上限を付けない
    > メモ: 残る制限。文字数の上限を厳しくするときに、絵文字などを含んで SQL では決められない公開中の記事が約 45,000 件を超えると、確かめた記事のキーが D1 の値の上限（2 MB）を超えて 500 になる（計算上の値）。断った記事の題名は切り詰めずに返すので、数百 KB の題名が 100 件近く並ぶと Worker のメモリが足りなくなりうる
  > メモ: フィールドを消しても記事の JSON に値が残る（ADR 0011）。残った値が同じ ID の足し直しで復活しないように、消した ID は再利用を禁止する（上の「消したフィールドの ID をコレクションに記録し…」）。フィールドを消すときに既存の記事を一括では書き換えない（件数が多いと時間がかかるため。人間が決定済み: 2026-12-26）
- [x] コレクションの削除は中身ごと行い、確認のときにコレクションの名前を入力させる（[ADR 0011](docs/decisions/0011-domain-model.md)）
- [x] コレクションの削除の API が名前だけで対象を決めるため、削除の画面を開いている間に名前が付け替えられると別のコレクションが消える。更新も、版が偶然一致すると別のコレクションを上書きする。どちらもコレクションの ID も送る形にする（人間が決定済み: 2026-12-26）
  > 対応: 更新は本文の `id`、削除はクエリの `?id=` で、見ていたコレクションの内部の ID を必ず送る（なければ 400 の `invalid_request`）。URL の名前で引いたものと ID が違えば、どちらも 404 の `not_found` にする（送った ID のコレクションは、その名前ではもう見つからないため。画面の文言は「ほかの人が名前を変えたか、削除した」のまま使える）

### コンテンツ管理

- [x] コンテンツ CRUD API（楽観ロック付き。`/api/collections/:collection/contents` の下に、一覧・作成・取得・下書きの保存（`PUT .../draft`）・公開（`POST .../publish`）・非公開（`POST .../unpublish`）・削除。一覧は `?page=&limit=`（上限 100）で総件数を返す。[ADR 0015](docs/decisions/0015-admin-api.md)）
  > メモ: 1 コミットに収まらないので、下のサブタスクに分けた（2026-12-26）。このあとに並ぶタスクのうち、「保存して公開」・下書きの保存と公開と非公開・`media_usages` の書き換え・必須のチェックは 2 と 4 で、コンテンツの削除（確認のダイアログを除く）は 1 と 3 で実装し、終わったところで一緒にチェックを付ける。スラッグの変更（`PATCH .../slug`）は含めず、スラッグのタスクで行う
  - [x] 1. コンテンツのモデルとリポジトリ（作成・1 件の取得・一覧と総件数・削除）。中身はロケールごとに持つので、ロケールは引数で受け取る（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）。作成は `contents`・`content_locales`・`media_usages` を 1 回の `batch` で書く（作るときの中身にも画像が入りうる）。中身から画像のメディアの ID を集める処理は `core/domain` に置く。スラッグの重なりは `slug_taken` を返し、オブジェクト形式の 2 件目も予想できる失敗として返す。libSQL と D1 の両方でテストする
    > メモ: DB から読んだ中身は、値の形（文字列・数・真偽値・画像・`null` のどれか）だけを確かめる。今のフィールド定義では検証しない。フィールドを消したり条件を厳しくしたりしたあとの記事は定義に合わないことがあり、読めなくなると直せないため（[ADR 0011](docs/decisions/0011-domain-model.md) の論点 5）
    > 対応: `core/domain/content.ts` に `Content`（ロケール共通の項目と、1 つのロケールの `draft`・`published`・`version`・日時・更新者）、作るときの `NewContent`、一覧の条件 `ContentListQuery` を置いた。リポジトリは `packages/db/src/content-repository.ts`（`list`・`findById`・`insert`・`delete`）。一覧は、作成・更新・公開・改訂の日時での並べ替え（同じ日時は ID の順）と、状態（`draft`・`published`・`published_with_draft`）での絞り込みができる。`findById` はコレクションの ID も受け取り、ほかのコレクションのものは返さない。`insert` は必ず下書き・版 1 で作り、失敗は `slug_taken`・`content_exists`（オブジェクト形式の 2 件目）・`media_not_found`（`details.mediaIds` に、ない画像の ID）・`not_found`（コレクションが消されていた）で返す。`content_exists` と `media_not_found` は ADR 0015 の表にない（API の `code` も同じ名前にすることは 3 に記載）。外部キーの違反は、SQLite がどの外部キーかを教えないので、失敗したあとに参照先を引き直して見分ける。画像の ID を集める `collectMediaIds` と、読んだ中身の形を確かめる `storedContentDataSchema` を `core/domain/content-data.ts` に置いた
    > メモ: 一覧の並べ替え用のインデックスは足していない。コレクションでの絞り込みは `contents` の `collection_id` と `slug` の一意インデックスが効き、更新・公開・改訂の日時は別のテーブル（`content_locales`）にあるので、`collection_id` と合わせたインデックスを張れない。件数が増えて遅くなったら（公開 API の一覧を含む）見直す
  - [x] 2. リポジトリの下書きの保存・公開・非公開（`version` 付き）。`media_usages` の入れ直しを同じ `batch` に入れ、版の食い違いは `version_conflict` を返して何も変えない。公開日時は初回だけ、改訂日時は公開のたびに入れる。libSQL と D1 の両方でテストする
    > 対応: 状態の移り変わりは `core/domain/content.ts` の純粋な関数（`saveDraft`・`publishContent`・`unpublishContent`）で計算し、リポジトリは結果（`ContentChanges`）を `update(id, locale, changes, readVersion)` で書くだけにした。「保存して公開」も `publishContent` に中身を渡して 1 回の更新で済む。`update` は `version_conflict`・`not_found`・`media_not_found` を返し、失敗したら何も変えない。`media_usages` は、同じ `batch` の中で全ロケールの下書きと公開中の中身を SQL（`json_each`）で読んで入れ直す。アプリで先に読むと、ほかのロケールが同時に保存されたときに古い中身で書いてしまうため（版はロケールごとなので楽観ロックでは防げない）。作成（`insert`）も同じ文を使うようにした。更新日時と更新者は、公開と非公開でも変える（人間が決定済み: 2026-12-26）。編集中の下書きがある記事を非公開にしたときは、下書きを残し、公開中だった中身は捨てる（人間が決定済み: 2026-12-26。変更履歴は Phase 2 なので、捨てた中身は戻せない）
  - [x] 3 の前に: 既定のロケールを `settings` から読む処理（人間が決定済み: 2026-12-26。3 とは別のタスクにする）。公開 API やタイムゾーンの設定でも同じ形で足せるようにする（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
    > 対応: 管理用のリポジトリの束に `settings`（`SettingsRepository`）を足し、`getDefaultLocale()` を `packages/db/src/settings-repository.ts` で実装した。ほかの設定（使えるロケール・タイムゾーン）は、使う機能を作るときにメソッドを足す。行がないときや値が壊れているときは、`ja` で補わずに例外にする（別のロケールを既定にしているサイトで、違うロケールに黙って書き込まないため）。ロケールの検証 `localeSchema` を `core/domain/locale.ts` に置き、BCP 47 の正規の形（`en-US`。`en-us` は不可）に限った。公開用の束には、公開 API の取得を作るときに足す
  - [x] 3. API の一覧・作成・取得・削除。コレクションの API の形（`can()`・エラーの表・`validateJson()`・`permissions.test.ts`）に合わせるので、その API（「スキーマ管理」の一覧・作成・取得）が `main` に入ってから始める。スラッグを指定しなければ自動で振り、真偽値の既定値を入れる。中身は `createContentDataSchema(fields, "draft")` で検証し、合わなければ 422 の `validation_failed` にする
    > メモ: 既定のロケールは、管理用の束の `settings.getDefaultLocale()` で読む（上のタスク）
    > 決定（人間が決定済み: 2026-12-26。[ADR 0015](docs/decisions/0015-admin-api.md) の表にないもの）: オブジェクト形式の 2 件目の作成は 409 の `content_exists`、メディア一覧にない画像の指定は 422 の `media_not_found`（`details.mediaIds` に、ない画像の ID）にする。`media_not_found` は 4 の保存と公開でも使う
    > 対応: サービスを `core/application/contents.ts`、ルートを `api-admin/src/routes/contents.ts` に置いた。作成の本文は `{ slug?, data }`、応答は `id`・`slug`・`locale`・`status`・`draft`・`published`・`version`・日時・作成者と更新者の ID。一覧は `{ contents, totalCount, page, limit }` で、クエリは `page`・`limit`（既定 20）・`orders`（公開 API と同じ `-updatedAt` の形。既定は更新が新しい順）・`status`。`status=published` は、サイトに出ているものすべて（`published_with_draft` も含む）を返し、`published_with_draft` と `draft` はその状態のものだけを返す（人間が決定済み: 2026-12-26）。`draft` と `published` は今のフィールド定義にあるものだけを返し、あとから足したフィールドは `null` にする。真偽値の既定値は、作るときに項目が送られてこなかったときだけ入れる（`null` を送れば値なしのまま）。クエリの検証は `api-admin/src/validate-query.ts`。管理画面のエラーの文言に `content_exists` と `media_not_found` を足した
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: スラッグを省くと、読み間違えやすい文字を除いた 12 文字のランダムな英数字を振る。スラッグの上限は 100 文字。オブジェクト形式でスラッグを指定したら 400 の `invalid_request`。送られた中身に定義にない項目があれば、捨てずに 422 の `validation_failed`（4 の保存と公開でも同じ）。真偽値の既定値は項目を省いたときだけ入れ、`null` は値なしで残す（既定値を持つのは必須の真偽値だけに変えた。任意は省くと `null`。[ADR 0027](docs/decisions/0027-optional-boolean-default.md)）。あとから足したフィールドは、前からある記事では `null` で返す。削除では `version` を確かめない。一覧の知らないクエリは無視する
  - [x] 4. API の下書きの保存・公開（中身を含められる）・非公開。公開は `createContentDataSchema(fields, "publish")` で検証する。中身を省いた公開では、今の下書きを検証してから公開する
    > 対応: サービスを `core/application/contents.ts`（`saveContentDraft`・`publishContent`・`unpublishContent`）、ルートを `api-admin/src/routes/contents.ts` に足した。本文は、保存が `{ version, data }`、公開が `{ version, data? }`、非公開が `{ version }` で、どれも書き換えたあとのコンテンツを返す。版が古ければ、状態や中身を確かめる前に 409 の `version_conflict` にする。中身を含めた公開が失敗したときは、下書きも保存しない
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: 中身を省いた公開で、公開する下書きがなければ 409 の `no_draft`。公開していない記事の非公開は 409 の `not_published`。保存と、中身を含む公開は、送られた中身で全体を置き換え、省いた項目は `null` にする（真偽値も既定値で埋めない）。消したフィールドの値が残る記事は、その記事を保存・公開したときに DB からも値が消える。**フィールドを削除しても、既存の記事を一括では書き換えない**（件数が多いと時間がかかるため。人間の指摘）。版が古く中身にも誤りがあれば、先に `version_conflict` を返す。中身を含む公開には、公開と編集の両方の権限が要る
- [x] 公開のリクエストに中身を含められるようにし、「保存して公開」を 1 回の `batch` で行う。中身を省けば今の下書きを公開する（[ADR 0015](docs/decisions/0015-admin-api.md)）
  > 対応: 「コンテンツ CRUD API」のサブタスク 2 と 4 で実装した
- [x] 下書きの保存・公開・非公開。公開中のものを編集して保存すると下書きに入り、公開したときにサイトに出る。非公開にすると下書きに戻る（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: 「コンテンツ CRUD API」のサブタスク 2 と 4 で実装した
- [x] 下書きの保存・公開・非公開のとき、その記事の全ロケールの `draft_data` と `published_data` から画像のメディアの ID を集め、`media_usages` のその記事の組を消して入れ直す処理を、`content_locales` の更新と同じ `batch` に入れる。楽観ロックで失敗したら `media_usages` も変わらないことをテストする（[ADR 0014](docs/decisions/0014-db-design.md)）
  > 対応: 「コンテンツ CRUD API」のサブタスク 2 で実装した
- [x] 必須は公開するときだけ確かめる。型のチェックは下書きの保存でも行う（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: 「コンテンツ CRUD API」のサブタスク 2 と 4 で実装した
- [x] コンテンツは完全に削除する（確認のダイアログを出す。ゴミ箱は Phase 2）。削除した記事が使っていたメディアは「使われていない」扱いになる（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > メモ: API（`DELETE`）はサブタスク 3 で実装した。画面の確認のダイアログは「管理画面: コンテンツ一覧・作成・編集・削除」の 3 で作った
- [x] スラッグ: 作るときに指定しなければ自動で振り、あとから変えられる。古いスラッグは 404 にする（[ADR 0010](docs/decisions/0010-overview.md)）。変更は下書きとは別の操作（`PATCH .../contents/:id/slug`）で、すぐ公開 API に反映する。公開中の記事なら画面で警告する（[ADR 0015](docs/decisions/0015-admin-api.md)）
  > メモ: 作るときに指定・自動で振る処理はサブタスク 3 で実装した（`core/domain/slug.ts`）。残りは変更の API と画面の警告
  > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）:
  >
  > - 同時に変えたら、あとから変えた人のスラッグになる。版は確かめない（削除と同じ）
  > - 更新日時・更新者・版は変えない。ほかの人が編集中でも、その保存は競合しない。公開 API の `updatedAt` では、スラッグの変更に気づけない
  > - 空いた古いスラッグは、ほかの記事がすぐ使える
  > - オブジェクト形式で送られたら、作成のときと同じ 400 の `invalid_request` にする
  > - 公開中の記事でも、必要な権限は編集（`content:update`）だけにする
  > - 401 を受けても読み込み直さず、入力を残して案内する（[ADR 0030](docs/decisions/0030-unauthenticated-on-save.md) に追記）
  > - 保存していない入力があっても、スラッグだけを変え、入力は残す
  > - 下書きの記事では、開いたあとで公開されていた場合に古い URL が 404 になることを案内する
  >
  > 対応: API は `{ slug }` を受け取り、変えたあとのコンテンツを返す。画面は編集画面のスラッグの横のボタンから、`ChangeSlugDialog.tsx` で変える。ほかの人の更新を上書きしないように、画面が持つ版は、応答の版に差し替えない。画面のスラッグが古いことがあるので、同じスラッグのまま押しても送る。公開 API で古いスラッグが 404 になることは、通しの E2E で確かめる
- [x] コンテンツの大きさの上限を決める。今は本文の大きさを確かめないので、D1 の 1 行の上限（2 MB）を超える中身を送ると 500 になる。上限と超えたときの `code`、一覧の応答で中身を省くか（今は 1 件ごとに全文を返す）を、人間に聞いて決める
  > 決定（人間が決定済み: 2026-12-26）: 1 回に送る中身は 900 KB（900,000 バイト）までにし、超えたら 413 の `content_too_large` にする。D1 の 1 行の上限は 2 MB で、下書きと公開中の中身が同じ行に入るため。一覧では、テキストエリアの値だけを省く
  > 対応: 大きさは、中身を JSON にしたときの UTF-8 のバイト数で測る（値がない項目は数えない。`core/domain/content-data.ts` の `maxContentDataBytes`）。作成（真偽値の既定値を入れたあと）・下書きの保存・公開（中身を省いたときは今の下書き）で、フィールド定義の検証より先に確かめる（版が古ければ `version_conflict` が先）。`details.maxBytes` に上限を入れる。上限の中身が下書きと公開中の両方に入ることを、D1 と libSQL の両方でテストした。一覧では、テキストエリアの項目を `draft` と `published` からキーごと省く（`null` にすると、値がないものと見分けられないため）
- [x] コンテンツの一覧で、省くテキストエリアの値を DB からも読まないようにする（`ContentListQuery` で省く項目を渡し、SQL の JSON の関数で除く）。今は全文を読んでからアプリで省くので、上限に近い大きさの記事が並ぶと、Worker のメモリの上限（128 MB）を超えて一覧が 500 になりうる（1 行は最大で約 1.8 MB、1 ページは最大 100 件）
  > 対応: `ContentListQuery` の `omitFieldIds` で省く項目を渡し、`content-repository.ts` が SQL の `json_remove` で除いて読む。応答は変わらない。消したフィールドの値も記事に残っていて、応答には入れないので、一緒に省く。D1 のパラメータと関数の引数の上限を超えないように、省く項目は 1 つの JSON で渡す
- [x] コレクションのスキーマから Valibot のバリデータを動的に組み立てる（API と管理画面のフォームで同じものを使う）
  > 対応: `core/domain/content-data.ts` の `createContentDataSchema(fields, stage)` で組み立て、`@kiji/core` から export した。`stage` は `draft` と `publish` で、下書きでは値の型と形だけを確かめ、必須と、フィールドの設定による条件（文字数・最小と最大・整数・選択肢）は公開するときだけ確かめる（人間が決定済み: 2026-12-26。書きかけの記事や、設定を厳しくして合わなくなった下書きも保存できるように）。値がないもの（項目がない・`null`・文字列で持つ種類（テキスト・テキストエリア・セレクト・日付・日時）の空文字と空白だけ）は `null` にそろえ、必須のエラーの種類は `non_nullable` に統一した。定義にない項目は取り除く（消したフィールドの値が残る下書きも保存・公開できるように）。画像の値は `{ mediaId, alt }`（alt は空文字も可）。1 行のテキストは改行を受け付けない。文字数は UTF-16 の単位で数える（HTML の `maxlength` と同じ）
  > メモ: 真偽値の既定値（`default`）はバリデータでは補わない。新しいコンテンツを作るとき（作成の API と、管理画面のフォームの初期値）に入れる。エラーの文言は英語のままで、日本語にする方法は入稿のフォームで決める（「管理画面の基盤」のメモ）
- [x] 管理画面: コンテンツ一覧・作成・編集・削除
  > メモ: コンテンツの作成の API は、コレクションを URL の名前だけで決める。作成の画面を開いている間に名前が付け替えられると、別のコレクションに記事が入りうる。コレクションの更新・削除と同じように ID も送る形にするかを、作成の画面を作る前に人間に確認する
  > 決定（人間が決定済み: 2026-12-26）: 作成の API でもコレクションの ID を送る。違えば 404 の `not_found`
  > 対応: 作成の本文に `collectionId`（必須）を足した。URL の名前で引いたコレクションの ID と違えば、作らない
  > メモ: 次の「フィールド種別ごとの入力 UI」と合わせて、下の 1〜3 の順に進める（人間が決定済み: 2026-12-26）
  - [x] 1. 一覧と、テキスト・テキストエリアだけの作成・編集、下書きの保存、公開。表は `src/shared/ui/table.tsx` だけで作る
    > 決定（人間が決定済み: 2026-12-26）: 一覧の見出しには、最初の「テキスト」のフィールドの値を使う（下書きがあれば下書きの値。空なら「（タイトルなし）」）。入力欄がまだない種類は「入力欄はまだありません」と出して、保存してある値を残す。その種類が必須で値がなければ、公開できない理由を伝える
    > 対応: 画面は `/collections/:collection`（一覧）・`/new`（作成）・`/:id`（編集）（ADR 0010）。機能は `features/content-list` と `features/content-editor`、取得は `data/contents.ts` に置いた。保存は中身の全体を置き換えるので、入力欄のない種類の値も元のまま送る。必須と文字数は公開するときだけ、`core` の `createContentDataSchema` で確かめ、文言は issue の種類から決める（依存は足さない）。新しく作って公開するときは、作成と公開の 2 回に分けて送る。公開だけが失敗したら、作ったものの編集の画面に移り、理由を閉じるまで出す。フォームは開いたときの中身と版で始め、途中の取り直しでは差し替えない（取り直しに失敗したら、前に取った内容では始めない）。1 行の欄で Enter を押しても保存せず、保存はボタンだけで行う。`version_conflict` では入力を残し、控えてから読み込み直すよう伝える。スラッグは作るときだけ指定できる。一覧は 20 件ずつで、前後のページに移れる。更新日時は、タイムゾーンの設定の読み取りができてから出す
    > メモ: 保存せずに画面を離れると、確認なしで入力が消える（3 で確認を足す）。オブジェクト形式を一覧を挟まずに開くのは、「スキーマ管理」の「コレクションの形式」で行う（2026-12-27 に対応）
  - [x] 2. 残りの入力欄（数値・日付・セレクト・真偽値）。日時はタイムゾーンの設定の読み取りが、画像はメディアが要るので、それぞれができてから（下の「フィールド種別ごとの入力 UI」で行う）
    > 対応: 欄の値は、真偽値のほかは打ったままの文字列で持ち、送るときに `content-form.ts` で直す。数の読み取りはフィールドの追加の画面と `shared/lib/parse-number.ts` で共有する（全角も読める）。触っていない数は読み直さず、元の値を送る。日付はブラウザ標準の日付の欄（依存は足さない）。セレクトには「（選択なし）」を置き、今の選択肢にない値も見せる。範囲・整数・選択肢は公開するときだけ確かめ、数として読めない入力と途中まで打った日付は、下書きの保存も止める。任意の真偽値は「未設定・オン・オフ」から選び、必須はチェックボックスで、値がなければ既定値で始める（[ADR 0027](docs/decisions/0027-optional-boolean-default.md)）
    > 決定（人間が決定済み: 2026-12-26）: 数として読めない入力（「千円」「1,000」など）と途中まで打った日付は、欄に理由を出して下書きの保存も止める。今の選択肢にない値は「〇〇（今の選択肢にありません）」と見せて残し、公開するときに選び直してもらう。年を 2 桁で打った日付（0026 年など）は、画面でも断らずにそのまま受け付ける
  - [x] 3. 仕上げ。次の順に進める（2026-12-26 に分割）
    - [x] 保存せずに画面を離れるときの確認と、保存のときにログインが切れていた（401）ときの案内
      > 決定（人間が決定済み: 2026-12-26）: 変更があるときだけ確認する。画面の移動のほか、タブを閉じるときと再読み込みも対象にする。記事の保存・公開の 401 では、読み込み直さずに入力を残して案内する（[ADR 0030](docs/decisions/0030-unauthenticated-on-save.md)）
      > 対応: 変更があるかは `ContentEditor` が `hasUnsavedChanges()` で答え、ルートの `-LeaveGuard.tsx` が TanStack Router の `useBlocker` で確かめる。最後に保存した欄の値と比べるので、打ってから元に戻したものは変更とみなさない。401 で読み込み直さない保存は、`useMutation` の `meta.keepPageOnUnauthenticated` で示す。送っている途中は取り消せないので、確認の文言を変え、確認している間に保存が失敗したら元の文言に戻す
    - [x] 編集画面からの非公開と削除
      > 決定（人間が決定済み: 2026-12-26）: 非公開は、下書きがなくても毎回確認し、保存していない入力は、非公開にしたあとも欄に残す。削除は、確認のダイアログで「削除する」を押したら消し（名前などは入力させない）、一覧に戻る。元に戻せないことと、公開中ならサイトからも消えることを伝える。一覧の行からは消せるようにしない
      > 対応: 確認のボタンとダイアログは `ConfirmActionDialog.tsx` を両方で使う。非公開は開いたときの版を送り、更新されていたら止める。削除の API は版を確かめないので、開いたあとにほかの人が更新・公開していても消える（公開されていた場合のことは、確認の文言に書いた）。送っている間に離れたあとで失敗したら、移った先でトーストで伝える。非公開と削除の 401 では、読み込み直さずにダイアログで案内する（ADR 0030 に範囲の追加を記録）
      > 決定（人間が決定済み: 2026-12-26）: 削除では版を確かめず、今の確認のダイアログのままにする。非公開と削除の 401 でも、読み込み直さずに入力を残して案内する
    - [x] 一覧の表の機能（[ADR 0029](docs/decisions/0029-content-list-table.md) の論点 2）
      > 対応: `@tanstack/react-table` 9.3.8（MIT）を足し、表の `features` は列の表示だけを登録した。状態での絞り込みは URL の `?status=` に持つ（「公開中」には下書きのあるものも含む。API と同じ）。表示する列は `column-storage.ts` がコレクションの ID ごとに localStorage に覚え、選んだあとで増えたフィールドは出さない。見出しの列は隠せない。React Compiler を有効にしたストーリーと E2E で、列の切り替えと絞り込みのあとに表が描き直されることを確かめた。本番の JS は、全体で gzip 約 24 KB 増えた（約 258 KB → 282 KB。うち TanStack Table は約 10 KB で、ほかは列を選ぶメニューの部品など）
      > メモ: 日時の列と並べ替えは、タイムゾーンの設定の読み取りができてから足す。画像の列は、メディアの表示ができてから
    - [x] 編集と作成の画面から一覧に戻るときに、絞り込みとページ番号を引き継ぐ
      > 決定（人間が決定済み: 2026-12-27）: 引き継ぐ
      > 対応: 一覧と同じ `?status=` と `?page=` を、編集と作成の画面の URL にも持たせる（読み込み直しても残る）。戻るリンクのほか、削除のあとに一覧へ戻るときと、作成のあとに編集の画面へ移るときも引き継ぐ。件数が減ってなくなったページを開いたら、一覧のルートが、記事のある最後のページに移す（下の決定）
      > 決定（人間が決定済み: 2026-12-27）: 最後のページの唯一の記事を消したときは、記事のある最後のページへ自動で移る
  - [x] 編集中の下書きがある記事を非公開にするとき、公開中の中身が失われて戻せないことを、確認のダイアログで警告する
  - [x] 一覧の表に TanStack Table を使うかの ADR を提案する（TODO.md と architecture.md にない依存のため）。列はコレクションの定義から組み立て、並べ替えとページ送りは API に任せる（`manualSorting`・`manualPagination`）。表示する列の選択、行を選んでまとめて操作すること、見出しの行とタイトルの列の固定、長いタイトルの省略も検討する。表の見た目は `src/shared/ui/table.tsx` を使う
    > 対応: [ADR 0029](docs/decisions/0029-content-list-table.md)（2026-12-26 に人間が「使う」と決定）
  > メモ: 仮想スクロール（TanStack Virtual）は入れない。一覧は `?page=&limit=` で上限 100 件なので、ふつうに描画して足りる（[ADR 0015](docs/decisions/0015-admin-api.md)）。1 ページに 100 件を超えて出したくなったとき（無限スクロールなど）に見直す
  > メモ: 保存の失敗（`version_conflict` など、利用者に操作を求めるもの）をトーストで出すときは、既定の約 4 秒で消えると読み終える前に消えるおそれがある。エラーのトーストは自動で消さずに閉じるボタンを付ける（`duration: Infinity` と `closeButton`）か、`Toaster` の `toastOptions` でエラーの表示時間を長くする
- [x] 管理 API: タイムゾーンの設定を読めるようにする（日時の入力欄と、日時の表示の前提。設定を変えるのは Phase 2「タイムゾーン」）
  > 対応方針: [ADR 0032](docs/decisions/0032-read-settings.md)（2026-12-28 に人間が承認。日時の欄の決定も同 ADR の「決定」にある）
  > 対応: `GET /api/settings` で `{ timeZone }` を返す。値の検証は `core/domain/time-zone.ts` の `timeZoneSchema`（IANA の名前だけ。オフセットは不可）
- [x] 管理画面: フィールド種別ごとの入力 UI（MVP の範囲。[ADR 0011](docs/decisions/0011-domain-model.md) の論点 3。どの種類も「必須」と「説明文」を設定できる）
  > 対応方針: [ADR 0032](docs/decisions/0032-read-settings.md)（2026-12-28 に人間が承認。日時の欄の決定も同 ADR の「決定」にある）
  - [x] テキスト（最大文字数）
  - [x] テキストエリア（最大文字数）
  - [x] 数値（最小・最大、整数だけにするか）
  - [x] 日付（`PlainDate`。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  - [x] 日時（UTC で保存し、表示と入力は CMS のタイムゾーン）
    > 対応方針: [ADR 0032](docs/decisions/0032-read-settings.md)（2026-12-28 に人間が承認。日時の欄の決定も同 ADR の「決定」にある）
    > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）: 夏時間の終了などで 2 回ある時刻の選ばせ方
    > - 2 回ある時刻を入れたときだけ、欄の下に「1 回目（UTC-04:00）」「2 回目（UTC-05:00）」の 2 つを出す
    > - 選んでいなければ理由を出し、下書きの保存も止める
    > - 保存済みの日時を開いたときは、保存されているほうを選んだ状態で出す
    > - 時刻を変えたら選択を外し、選び直してもらう
    > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）: タイムゾーンの設定を読めないときは、日時のフィールドがある記事を開かず、理由と「もう一度読み込む」を出す
    > 対応: 変換は `shared/lib/local-date-time.ts` にまとめ、ネイティブの Temporal と polyfill の両方でテストした。設定は、定義や記事と同時に取り始め、日時のフィールドがあるときだけ待つ。これで全種類の入力欄がそろったので、「入力欄は、まだありません」の表示と、そのために公開を止める処理は消した
  - [x] セレクト（選択肢から 1 つ）
  - [x] 真偽値（既定値は必須のときだけ。任意は「未設定・オン・オフ」から選び、必須はチェックボックス。[ADR 0027](docs/decisions/0027-optional-boolean-default.md)）
  - [x] 画像（メディア一覧から選ぶか、その場でアップロードする（`Storage` 経由）。alt を一緒に入力する）
    > 注意: R2 の `put` は長さの分からない ReadableStream を拒否する。Content-Length がないアップロードは拒否する（[ADR 0015](docs/decisions/0015-admin-api.md)）。`contentType` は空文字を拒むように検証する
- [x] E2E テスト: 「スキーマを定義 → 入稿 → 公開 API で取得」のシナリオを Playwright で書く
  > 対応: `apps/admin-worker/e2e/scenario.spec.ts` に 2 本書いた。API の応答は差し替えず、admin-worker・public-worker と、2 つが共有するローカルの D1・R2 を通す。(1) リスト形式: 画面でコレクションとフィールド（テキスト・画像）を作り、画像をアップロードして下書きを保存し、API キーを発行する。下書きの間は公開 API に出ないこと、公開すると一覧・1 件・画像を取れること、キーがなければ 401 になること、公開後の下書きの編集が出ないことを確かめる。(2) オブジェクト形式: 公開すると、公開 API がその 1 件を直接返す。`playwright.config.ts` の `webServer` で public-worker の `wrangler dev` も起動する。D1・R2 は `apps/admin-worker/test-results/state` に置いてふだんの開発のデータと分け（流すたびに Playwright が空にする）、管理画面の開発サーバーを起動する前にマイグレーションを当てる。ローカル用の認証（`KIJI_DEV_AUTH`）は、E2E のときだけ `vite.config.ts` から渡す（`wrangler.jsonc` には書かない）。CI の定義は変えていない
  > 対応: このシナリオで見つけた不具合を直した。画像の一覧を読み込み終える前にアップロードが終わると、送った画像が一覧に出なかった（TanStack Query は、まだデータのない読み込みの途中では、取り直しを頼んでもその読み込みを使い回す）。取り直す前に、途中の読み込みを止める（`use-upload-media.ts`）
- [x] 管理画面: コレクションの作成と、コンテンツの保存・削除のあとも、読み込みの途中の一覧を止めてから取り直す。上の画像の一覧と同じ形で、最初の読み込みを終える前に作成・保存・削除が終わると、一覧が古いまま残るおそれがある（`use-create-collection.ts` と `use-content-actions.ts` の `storeContent`・`useDeleteContent`。コードを読んで気づいたもので、まだ再現していない）
  > 対応: 3 つとも E2E で再現したので直した（非公開も `storeContent` を通るので一緒に直っている）。途中の読み込みを止めてから取り直す処理は `shared/lib/refetch-latest.ts` にまとめ、画像のアップロードもこれを使うようにした

### メディア（[ADR 0010](docs/decisions/0010-overview.md)）

- [x] メディアの API を、次の順に分けて進める（2026-12-26 に分割。下のタスクは、終わったところでチェックを付ける）
  - [x] 1. メディアのモデルとリポジトリ（登録・一覧と総件数・1 件の取得・使用箇所・削除）。使われていれば DB の外部キーで弾き、`media_in_use` と使用箇所を返す。libSQL と D1 の両方でテストする
    > 対応: `core/domain/media.ts` と `db/src/media-repository.ts`。使用箇所はコンテンツの ID・スラッグ・コレクションの名前と表示名。削除は、呼ぶ側がストレージのファイルを消せるように、消したものを返す
  - [x] 2. 管理 API のアップロード（`POST /api/media`）。種類と大きさの検証、ランダムなキー、ストレージと DB の書き込みの順と、途中で失敗したときの後始末
    > 対応: サービスを `core/application/media.ts`、種類の判定を `core/domain/image-type.ts`、ルートを `api-admin/src/routes/media.ts` に置いた。先頭のバイトだけを読み、残りはメモリに載せずに R2 に流す。応答は 201 で、メディアの全項目を返す
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）:
    > - エラーは、Content-Length がなければ 411 `length_required`、10 MB を超えれば 413 `file_too_large`（`details.maxSize` に上限のバイト数）、種類が対象外なら 415 `unsupported_media_type`、本文が空なら 400 `invalid_request`
    > - Content-Type と中身の種類が食い違う画像は、中身が対応している種類でも 415 で断る
    > - R2 に保存してから DB に登録する。登録に失敗したら、登録されていないことを確かめてからファイルを消す。確かめられないか消せなければ、ファイルを残してキーをログに出す
    > - 写真の位置情報など（EXIF）は、サーバーでは消さずにそのまま保存する。~~管理画面で消してから送る~~ → 管理画面でも消さない（同じ日に人間が取り消し。下のタスク）
    > - ファイル名は必須で、前後の空白を除いて 1〜255 文字。幅と高さは 1〜65535 の整数。外れたら 400。10 MB は 10,485,760 バイトとし、ちょうどは受け付ける
    > - キーは、ランダムな 32 文字に種類の拡張子を付ける
  - [x] 3. 管理 API の一覧・1 件の取得（使用箇所を含む）・削除
    > 対応: 一覧は新しい順で、応答は `{ media, totalCount, page, limit }`（既定 20 件、上限 100 件）。削除は、使われているかを DB に判定させるので、DB の登録、ファイルの順に消す
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）:
    > - 使用箇所は、1 件の取得でも削除の 409 でも、先頭の 100 件と総件数（`usageCount`）を返す
    > - DB から消したあとでファイルを消せなければ、500 を返してキーをログに出す。ファイルは人が R2 から手で消す
    > - コレクションから消した画像のフィールドの値が記事に残っていても、「使用中」と数えない。下のタスク（ADR 0026）で対応した
  - [x] 4. 公開 API の `GET /v1/media/:key`（API キーの認証より前にルートを置く）
    > 対応: ルートを `api-public/src/routes/media.ts`、キーの形の判定を `core/domain/media.ts` の `isMediaKey` に置いた。`X-Content-Type-Options: nosniff` も付ける。一部だけの取得（Range）と ETag には対応していない
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）:
    > - DB の登録は確かめず、R2 にあれば返す。画像は訪問者のブラウザが 1 枚ずつ読むので、D1 に負荷をかけない。削除のときに R2 から消せなかったファイルは、手で消すまで URL を知っている人が見られる
    > - kiji が作る形（ランダムな 32 文字と画像の拡張子）でないキーは、R2 を読まずに 404 にする
    > - 画像がなければ、記事と同じ 404 の `not_found`。長くキャッシュさせるヘッダーは付けない
    > - URL に付いたクエリは無視する（記事の API は 400 にするが、キャッシュ対策などでクエリを付けるサイトで画像が出なくなるため）
- [x] メディアのアップロード・一覧・取得（使用箇所を含む）・削除の API（`/api/media`。R2 のキーは推測できないランダムな名前にする。使われていれば 409 の `media_in_use` と使用箇所を返す）
- [x] アップロードは `POST /api/media` に 1 枚につき 1 回、本文にファイルをそのまま入れて送る。ファイル名・幅・高さはクエリで送る（幅と高さはブラウザで測る）。種類は Content-Type とファイルの先頭のバイトの両方で確かめる（[ADR 0015](docs/decisions/0015-admin-api.md)）
- [x] 管理画面: 複数の画像を選んだら、同時に 3 本程度までにして 1 枚ずつ送り、ファイルごとに成功・失敗を見せる（[ADR 0015](docs/decisions/0015-admin-api.md)）
- [x] アップロードは画像だけ（JPEG・PNG・WebP・GIF・AVIF）。SVG は受け付けない。1 ファイルの上限は 10 MB（[ADR 0011](docs/decisions/0011-domain-model.md)）
- [x] 1 ファイルの上限（今は `core/domain/media.ts` の定数）を、設定で変えられるようにする（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応方針: [ADR 0034](docs/decisions/0034-upload-limit-setting.md)（2026-12-28 に人間が承認）
  - [x] 1. API: 上限の検証（1〜50 MB、1 MB 単位）、既定の行（10 MB）を入れるマイグレーション、`GET /api/settings` への `maxMediaSize` の追加、`PATCH /api/settings`、アップロードでの設定の参照
    > 対応: 検証は `core/domain/media.ts` の `maxMediaSizeSchema` と `core/domain/settings.ts`、マイグレーションは `0005_seed_max_media_size.sql`。上限の行が消えたり壊れたりしていても、`PATCH` で保存し直せば直る。ほかの設定を読めなければ、何も変えずに 500 にする。新しい admin-worker は、マイグレーションを当ててからデプロイする（先にデプロイすると、行がないので、アップロードと `GET /api/settings` が 500 になる）
  - [x] 2. 管理画面: 送る前の確認と案内で、設定の上限を使う。読めないときは案内から上限を省き、大きさの確認をサーバーに任せる
    > 対応: 上限は `data/settings.ts` の `maxMediaSizeQueryOptions()` で取り、送る処理（`use-upload-media.ts`）が、メディアの一覧と画像を選ぶダイアログを開くたびに取り直す。取り直している間は前の値を使わず、読めないときと同じに扱う（上限が上がっていたときに、送れる画像を断らないため）。キャッシュのキーは設定全体と分け、編集中の記事のタイムゾーンに影響しないようにした。`core` の定数 `MAX_MEDIA_SIZE` は消した
  - [x] 3. 管理画面: `/settings` の画面を作り、上限を変えられるようにする。ヘッダーの「API キー」の隣にリンクを置く
    > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）:
    > - 欄は「画像 1 枚の上限（MB）」の 1 つで、説明に、上げると表示が遅くなることがあることと、下げても前からある画像は残ることを書く。1〜50 の整数でなければ、送らずに欄の下に理由を出す
    > - 「保存」を押したときだけ保存する。値を変えずに押したら、送らずに「変更はありません」と出す（開いたあとにほかの人が変えた値を、古い値に戻さないため）
    > - 保存できたら「設定を保存しました」と出し、画面に残る。失敗したら理由を出し、入力を残す。401 だけは、ほかの設定系の画面と同じくページを読み込み直す（入力は消える）
    > - 保存せずに画面を離れても確認しない（設定の項目が増えたら見直す）
    > - 開くたびに最新の値を取り、取れるまで欄を出さない。取れなければ、理由と「もう一度読み込む」を出す。上限の行が壊れているときも同じで、この画面からは直せない
    > - ブラウザが CMS のタイムゾーンに対応していなくても開ける。ヘッダーのリンクは全員に見せる
    > 対応: `features/settings` と `routes/settings/index.tsx`。保存に失敗したあとは、実は保存されていることもあるので、元の値に戻して「保存」を押しても送る。送っている間に画面を離れたあとで失敗したら、ほかの画面と同じく、移った先で通知する
- [x] 使われているメディアは削除できないようにし、どこで使われているかを返す
- [x] 画像の使用箇所を、今あるフィールドの分だけ数える（`media_usages` に `field_id` を足す。マイグレーション・記事の保存・フィールドの削除・公開 API の画像の読み取りを直す）。コレクションから消した画像のフィールドの値が記事に残っていても、「使用中」と数えない（人間が決定済み: 2026-12-26）
  > 対応方針: [ADR 0026](docs/decisions/0026-media-usage-fields.md)（2026-12-26 に人間が承認）
  > 対応: マイグレーションは `0004_add_media_usage_field_id.sql`。今あるフィールドを読む文は `db/src/current-field-ids.ts` にまとめ、記事の保存の `batch` の中で使う。フィールドを消したかどうかは、コレクションの更新の `deletesFields` でリポジトリに渡し、同じ `batch` で、今の定義にないフィールドの使用箇所をすべて消す。公開 API の画像は、公開中の中身の JSON から引く。D1 と libSQL の両方で、前からある行が正しく埋まることもテストした。マイグレーションを当ててから新しい admin-worker をデプロイするまでは、画像のある記事を保存できない
- [x] 管理画面: 画像を送る前に、写真の位置情報などのメタデータ（EXIF）をブラウザで消す。サーバーでは消さず、画像は API キーなしで公開されるので、消さないと撮影場所を誰でも読める（2026-12-26 に人間が決定）。画面からアップロードできるようにするときに、一緒に入れる
  > 取り消し（人間が決定: 2026-12-26）: 消さずに、選んだファイルをそのまま送る。画像は API キーなしで公開されるので、写真に撮影場所が入っていれば誰でも読めることを説明した上での決定。消す処理は入れていない
- [x] 管理画面: アップロードのエラー（`file_too_large`・`unsupported_media_type`・`length_required`）の文言を `shared/lib/error-message.ts` と `messages.ts` に足す。今は「問題が起きました」になる
- [x] 管理画面で画像を表示する URL を決める（管理 API は画像の中身も URL も返さず、管理画面は公開 API のホスト名を知らない）。API の設計なので、下の画面を作る前に ADR で提案する
  > 対応: [ADR 0028](docs/decisions/0028-admin-media-url.md)（2026-12-26 に人間が承認）
- [x] 管理 API: 画像のファイルを返す `GET /api/media/:id/file` を足す（[ADR 0028](docs/decisions/0028-admin-media-url.md)）
- [x] 管理画面: メディア一覧の画面（アップロード・削除・使用箇所の表示）
  > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）:
  >
  > - 送れるのは、拡張子が JPEG・PNG・WebP・GIF・AVIF で、ブラウザで開ける画像。ほかは送らずに理由を出す
  > - アップロードのボタンの下に「写真に含まれる撮影場所などの情報も、そのまま公開されます。」と出す（2026-12-27 に決定）
  > - 拡張子と中身が食い違う画像は、中身の種類で送る。ファイル名は変えない
  > - 10 MB の上限は、元のファイルの大きさで見る
  > - 送っている途中で画面を離れるときは確認する。移っても残りは送り続けるが、結果は見られない
  > - 失敗した画像は、画像そのものの問題を除いて、やり直せる。届いたのに応答だけが失われた場合は、二重に登録されうる
  > - 送っている間は「結果を消す」を出さず、一覧は、選んだ画像をすべて送り終えてから取り直す（実装の細部）
  > - 削除は 1 枚の画面からだけで、確認は 1 回。使われていれば削除のボタンを出さず、使っているコンテンツを見せる
  > - なくなったページを開いたら、コンテンツの一覧と同じく、画像のある最後のページに移る（2026-12-27 に決定）
  >
  > 対応: 一覧は `/media`、1 枚の画面は `/media/:id`。機能は `features/media-library`。送る前の確認（種類の判定と寸法の測定）は、画像のフィールドからも使えるように `data/prepare-image.ts` に置いた。依存は足していない。ページ送りは、コンテンツの一覧と共通の `shared/ui/page-navigation.tsx` にした
- [x] 管理画面: 画像のフィールドから、メディア一覧の画像を選べるようにする
  > 決定（人間が決定済み: 2026-12-27。ADR にない挙動）:
  >
  > - 画像の一覧の取得とアップロードで 401 を受けても、記事の編集画面では読み込み直さず、入力を残して案内する（[ADR 0030](docs/decisions/0030-unauthenticated-on-save.md) に追記）
  > - 代替テキストが空でも公開できる。説明文で入力を促すだけにする
  > - 違う画像に変えても、代替テキストは残す
  > - ダイアログで送った画像は自動では選ばず、一覧に出たものを押して選ぶ
  > - 画像を送っている途中でほかの画面に移るときは確認する。保存していない変更もあれば、そちらの確認だけにする。記事の作成や削除が済んだあとの移動は止めない
  > - 選んだ画像が保存の前に消されていたら、保存を止めて、その欄に選び直すように出す
  >
  > 対応: 欄は `features/content-editor/ImageField.tsx`、選ぶダイアログは `features/media-library/MediaPickerDialog.tsx`。機能同士は import できないので、ルートの `-ImagePicker.tsx` がつなぐ。依存は足していない。メディアの一覧（`/media` の画面も）は、前に取れた一覧が残っていても、取り直しに失敗したら案内を出すようにした
- [x] 管理画面: 記事の編集画面を離れるときの確認（`-LeaveGuard.tsx`）の、履歴の扱いの穴を直す。どちらもコードを読んで見つけたもので、先に E2E で再現を確かめる
  > - 「戻る」で確認が出ている間に「進む」を押してから残ると、ページが読み込み直されるか、次の「戻る」で URL だけが変わるおそれがある
  > - 「移動する」を選んで移動先を読み込んでいる間に、作成や削除が済むと、編集の画面や一覧に引き戻されるおそれがある
  >
  > 対応: どちらも E2E で再現した。「戻る」の確認中に「進む」を押しても、確認は出したままにし、選んだボタンのとおりに動かす。ルーターの `withResolver` は、この画面に戻ってきたことを見分けられないので使わない。移動先を読み込んでいる間に作成や削除が済んでも、引き戻さない。その間に「戻る」でこの画面に戻ったら、済んだ操作のあとの移動を行う
- [x] 管理画面: 記事の編集画面で「移動する」を選び、移動先を読み込んでいる間に「戻る」で編集の画面に戻ったときの確認を見直す。保存していない変更があると、戻る操作にも確認が出て、「編集を続ける」を選ぶと移動先へ進み、入力が消える。答える前に移動先の読み込みが済むと、URL だけが編集の画面のままになる
  > 決定（人間が決定済み: 2026-12-27）: 編集の画面に戻るときは、入力が消えないので確認せずに戻す
  > 対応: 読み込み中の「戻る」「進む」が、いま表示している画面の履歴（ルーターの `resolvedLocation`）に戻るものなら聞かない
- [x] 管理画面: 記事の編集画面で「保存せずに移動」を選び、移動先を読み込んでいる間に、別のリンクを押すなどして出た確認で「編集を続ける」を選んでも、先に選んだ移動先の読み込みが済むとそちらに移り、入力が消える（前からの挙動）
  > 対応: 人間の決定（2026-12-28）で、「編集を続ける」（作成を送っている間は「この画面で待つ」）を選んだら、先に選んだ移動も取り消して編集の画面に残すようにした（`-LeaveGuard.tsx`）。編集の画面の履歴に戻る。「戻る」で離れる途中に続けてリンクで離れると、その履歴は上書きされて残っていないので、そのときだけ編集の画面を履歴に足して開く。入力はどちらでも残る
- [x] 管理画面: 記事の編集画面で「保存せずに移動」を選び、移動先を読み込んでいる間に別のリンクなどで 2 つ目の確認が出たとき、答える前に先の移動先の読み込みが済むと、確認ごと画面が移り、入力が消える（前からの挙動。コードを読んで気づいたもので、まだ再現していない）。「編集を続ける」を選んだ直後、履歴が編集の画面に戻り終えるまでのごく短い間に読み込みが済んだときも同じ
  > 決定（人間が決定済み: 2026-12-28）: 直さない。一度は「保存せずに移動」を選んでいて、まれな操作なので、今のままにする
- [x] 管理画面: コンテンツの一覧に、画像のフィールドの列を足す（[ADR 0029](docs/decisions/0029-content-list-table.md) の論点 2）
  > 決定（人間が決定済み: 2026-12-28。ADR にない挙動）:
  >
  > - セルには 40px ほどの小さな画像だけを出す。代替テキストは読み上げにだけ使い、空なら決まった名前にする
  > - 画像は切り抜かずに全体を収め、見えるところまで来たら読み込む。押しても何も起きない
  > - 読み込めなければ、同じ大きさの枠に壊れた画像のアイコンを出し、「画像を表示できません」と読み上げる
  > - はじめは出さず、「表示する列」で選んだときだけ出す。はじめから出す「定義の順に 2 つまで」にも数えない（元の大きさのファイルを、一覧を開くたびに読むため）
  > - 下書きがあれば下書きの画像を出し、画像がなければ空欄にする
- [x] 公開 API: `GET /v1/media/:key` で R2 から返す（API キーは求めない。`media` はコレクション名の予約語にする。`Cache-Control: public, max-age=31536000, immutable` を付ける。[ADR 0016](docs/decisions/0016-public-api.md)）

### 公開 API

> メモ: 1 コミットに収まらないので、次の順に分けて進める（2026-12-26）。下のタスクは、終わったところでチェックを付ける
>
> 1. API キーの生成（値・ハッシュ・先頭の数文字）と、公開 API の認証のミドルウェア
> 2. 管理 API の API キーの発行・一覧・失効（`/api/api-keys`）。画面は別のタスクにする
> 3. 公開用の束に、コレクション・既定のロケール・公開中のコンテンツの読み取りを足し、1 件の取得（`/v1/:collection/:slug` と、オブジェクト形式の `/v1/:collection`）を作る。レスポンスの形（フィールドを一番上に並べる・画像・日時）もここで作る
> 4. リスト形式の一覧（`offset`・`limit`・`orders`）
> 5. 2 つの Worker を同時に動かして、管理画面で公開した記事を読めることを確かめる

- [x] API キー認証ミドルウェア（`Authorization: Bearer <キー>` で受け取り、SHA-256 のハッシュで照合する。失効したキーは 401。[ADR 0016](docs/decisions/0016-public-api.md)）
  > 対応: `api-public/src/app.ts` のミドルウェアが、`core/application/verify-api-key.ts` の `verifyApiKey` でリクエストのたびに照合する。公開用の束（`PublicRepositories`）の最初のリポジトリとして `apiKeys.isActive(keyHash)` を足した。画像（`/v1/media/:key`）はキーを求めないので、作るときにミドルウェアより前にルートを置く
  > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: 401 の `code` は管理 API と同じ `unauthenticated` にし、キーがない・違う・失効したを区別しない。キーがなければ、存在しないパスも 404 ではなく 401 にする（`/v1` の下は、画像のほかはすべて先にキーを確かめる）。キーは `kiji_` と、読み間違えにくい英小文字と数字 40 文字にし、一覧で見分けるために `kiji_` と先頭の 8 文字を残す
- [x] API キーは `kiji_` で始まる十分に長いランダムな文字列にし、DB には SHA-256 のハッシュ（16 進数の小文字）と、一覧で見分けるための先頭の数文字（`kiji_` と 4〜8 文字。DB の CHECK 制約に合わせる）だけを残す（[ADR 0016](docs/decisions/0016-public-api.md)）
  > 対応: `core/domain/api-key.ts` に、値の生成（`kiji_` と、読み間違えにくい英小文字と数字 40 文字。200 ビット）・ハッシュ・先頭の数文字（`kiji_` と 8 文字）を作る関数を置いた。DB に書くのは発行の API（サブタスク 2）
- [x] 管理画面と管理 API: API キーの発行・一覧・失効（`/api/api-keys`。失効は `DELETE` で、行は残して失効日時を入れる。[ADR 0015](docs/decisions/0015-admin-api.md)）。値は発行したときに一度だけ表示する。1 つのキーで全コレクションを読める（[ADR 0011](docs/decisions/0011-domain-model.md)）
  - [x] 管理 API（`GET`・`POST /api/api-keys`、`DELETE /api/api-keys/:id`）
    > 対応: サービスを `core/application/api-keys.ts`、ルートを `api-admin/src/routes/api-keys.ts`、リポジトリを `db/src/api-key-repository.ts` に置いた。発行の本文は `{ name }`、応答は `id`・`name`・`keyPrefix`・`createdAt`・`revokedAt` と、発行のときだけ値の `key`（`Cache-Control: no-store` を付ける）。一覧は `{ apiKeys }`
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: 失効したキーも、失効日時を付けて一覧に出し続ける。失効済みのキーをもう一度失効させたら 204 にし、失効日時は最初のまま変えない。名前は必須で、前後の空白を除いて 1〜100 文字。同じ名前で何本でも発行できる。一覧は新しい順に全件を返し、ページ分けと発行数の上限は設けない
  - [x] 管理画面（`/settings/api-keys`。[ADR 0010](docs/decisions/0010-overview.md)）: 一覧・発行（値を一度だけ表示する）・失効（確認のダイアログ）
    > 対応: 機能は `features/api-keys`、取得は `data/api-keys.ts`、ルートは `routes/settings/api-keys.tsx`。値を見せている間は一覧を取り直さない（401 を受けるとページを読み込み直して、値を失うため）。閉じたら、値を画面の状態とキャッシュから消す。依存は足していない
    > 決定（人間が決定済み: 2026-12-27。ADR にない挙動）:
    > - 発行日時と失効日時は、タイムゾーンの設定を読めるようになる（Phase 2「タイムゾーン」）まで出さず、状態（有効・失効済み）だけを出す
    > - 発行した値のダイアログは、「保管したので閉じる」でだけ閉じる（Esc や外側のクリックでは閉じない）。コピーのボタンを付ける
    > - 発行の途中か、値を見せている間に画面を離れるときは確認する。値を見せている間は、タブを閉じるときと再読み込みでも確認する。発行の途中で離れて値を見せられなかったら、失効させて発行し直すよう通知する
    > - 発行の応答を受け取れなかったら（通信の失敗、500 など）、発行されている可能性を伝え、増えていたら失効させるよう案内する
    > - 失効は、確認のダイアログで「失効させる」を押したら行う（名前は入力させない）。同じ名前のキーがありうるので、キーの先頭も見せる
    > - 失効したキーは、有効なキーと同じ一覧に、新しい順のまま薄い色で残す
    > - ヘッダーに「API キー」のリンクを足す（`/settings` の画面は作らない）
    > - 一覧の取り直しに失敗したら、前の一覧を残し、上に理由と「もう一度読み込む」を出す
- [x] コレクション単位の一覧・詳細取得エンドポイント（`/v1/:collection`, `/v1/:collection/:slug`。オブジェクト形式は `/v1/:collection` がその 1 件を返す。レスポンスには `id`（UUID）と `slug` の両方を含める。[ADR 0010](docs/decisions/0010-overview.md)）
  > メモ: 既定のロケールは `settings` から読む（`ja` を直接書かない）。今は管理用の束にしかないので、公開用の束（`PublicRepositories`）にも読み取りのメソッドを足す（管理用の実装は `packages/db/src/settings-repository.ts`）
  - [x] 1 件の取得（`/v1/:collection/:slug` と、オブジェクト形式の `/v1/:collection`）
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: コレクションがない・記事がない・公開していない・形式と URL が合わないときは、どれも同じ 404 の `not_found` にし、理由を区別しない。`?locale=` で既定のロケールのほかを指定されたら、対応する（Phase 2）までは、無視せずに 400 の `invalid_request` にする（黙って日本語が混ざらないように。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）。既定のロケールの指定は通す。必須の真偽値に値がない記事は、今のフィールド定義の既定値を返す（既定値を変えると、公開済みの記事の応答も再公開なしで変わる）。一覧でも同じにする
  - [x] リスト形式の一覧
    > 対応: `core/application/published-contents.ts` の `getPublishedCollection`（形式を見て、一覧かオブジェクト形式の 1 件を返す）と、公開用の束の `contents.listPublished`。クエリの検証は `core/domain/content.ts` の `parsePublishedListParams`
    > 決定（人間が決定済み: 2026-12-26。ADR にない挙動）: 対応していないクエリ（`filters`・`fields` など）は、無視せずに 400 の `invalid_request` にする（絞り込めていないことに気づけるように。1 件の取得でも同じ）。`orders` を省いたら `-publishedAt`。`limit`（1〜100）と `offset`（0〜1,000,000）は、範囲の外なら丸めずに 400。公開中の記事が 1 件もなければ、404 ではなく 200 で空の一覧を返す
    > メモ: 値がないときの既定値の当てはめは `core/domain/content-data.ts` の `toPublicData` の 1 か所にまとめてある。一覧でも同じ関数を使う（人間の指示）
- [x] `published` のコンテンツだけを返す（公開中の中身だけ。下書きの中身は返さない）
  > 対応: 公開用の束の `contents.findPublished` が、公開中の中身だけを読む（下書きの列は SELECT もしない）。一覧の `contents.listPublished` も同じ条件（`public-content-repository.ts` の `published()`）を使う
- [x] 1 件はフィールドを一番上の階層に並べて返す（microCMS と同じ。[ADR 0016](docs/decisions/0016-public-api.md)）。今のスキーマにあるフィールドだけを返す。値のない必須のフィールドは既定値、任意のフィールドは `null` で返す（[ADR 0011](docs/decisions/0011-domain-model.md)）
  > 対応: `core/application/published-contents.ts` の `getPublishedContent` と、`api-public/src/routes/contents.ts`。値のない必須のフィールドで既定値を返すのは、今の定義で既定値を持つ真偽値だけ（`content-data.ts` の `toPublicData`）。ほかの種類は、必須のフィールドを足すときの既定値の持ち方が決まったら足す（「スキーマ管理」の、食い違うスキーマの変更を拒否するタスク）。それまでは `null` になる
- [x] 画像のフィールドは `{ url, alt, width, height }` の形で返す。`url` はリクエストを受けたホストをもとにした絶対 URL。`createdAt`・`updatedAt`・`publishedAt`・`revisedAt` も UTC の ISO 8601 で返す（[ADR 0011](docs/decisions/0011-domain-model.md)、[ADR 0016](docs/decisions/0016-public-api.md)）
  > 対応: 記事と画像の情報を 1 回の `batch` で読む（間に画像の差し替えと削除が入っても食い違わないように）。`/v1/media/:key` そのものは「メディア」のタスク
- [x] 一覧は `{ contents, totalCount, offset, limit }` の形で返す。`?offset=&limit=`（既定 10、上限 100）と、日時だけの並べ替え `?orders=-publishedAt` に対応する（[ADR 0016](docs/decisions/0016-public-api.md)）
- [x] エラーは管理 API と同じ `{ error: { code, message, details } }` で返す（401・404・400。[ADR 0016](docs/decisions/0016-public-api.md)）
  > 対応: 401 は認証のミドルウェア、404 と 400 は記事のルートと `app.notFound` で返す（API キー・1 件の取得・一覧のサブタスクで作った）
- [x] CORS は許可しない（サイトのサーバー側からだけ呼ぶ。[ADR 0016](docs/decisions/0016-public-api.md)）
  > 対応: CORS のヘッダーを付ける処理を置かず、成功・401・404・405・プリフライトのどの応答にも `Access-Control-*` が付かないことを `api-public/src/app.test.ts` で確かめる
- [x] `pnpm dev:admin` と `pnpm dev:public` を同時に動かし、管理画面で公開した記事を、動かしたままの public-worker から読めることを確かめる（2 つの workerd のプロセスが `.wrangler/state` の同じ D1 のファイルを開く。読めない・古い値が返るなら、`@cloudflare/vite-plugin` の `auxiliaryWorkers` などで 2 つの Worker を 1 つのプロセスで動かす形に切り替える）
  > 対応: 2 つのプロセスのままで読めることを確かめた（2026-12-26。構成は変えていない）。記事の画面がまだないので、公開は管理 API を直接呼んで行った。公開・非公開・コレクションの削除・API キーの発行と失効は、どれも直後の公開 API の応答に出た。「公開 → 読み取り」を 50 回くり返して古い値は 0 件、8 並列で一覧を読みながら 150 回公開しても、どちらも失敗しなかった。手順は README の「記事を公開して、公開 API で読む」に書いた
  > メモ: アクセスが集中すると、両方のログに `error exporting spans to the OTLP collector … SQLITE_BUSY` が出る。開発サーバーが実行の記録を書き出すときのエラーで、記事の D1 とは別のファイル（`.wrangler/state/v3/observability`）を使う。応答には影響せず、1 秒に 1 回ほどの操作では出なかった

### デプロイ

- [ ] 本番 D1 にマイグレーションを適用する
- [ ] admin-worker / public-worker をデプロイする

---

## Phase 2: 実用レベル

### ステータス管理・予約公開

- [ ] 予約公開の状態を足す（下書き・公開中・公開中（下書きあり）は Phase 1。[ADR 0011](docs/decisions/0011-domain-model.md)）
- [ ] 公開日時を編集者が手で直せるようにするかを決める（過去の記事を移すときに要る。[ADR 0011](docs/decisions/0011-domain-model.md)）
- [ ] **予約公開は Cron なしで成立させる**: `status = 'scheduled' AND publish_at <= now` を公開済みとして扱うクエリ条件を `core` に置く
- [ ] Cron Triggers は「予約時刻を迎えたときに Webhook を送り、キャッシュを削除する」補助としてだけ使う

### タイムゾーン（人間が決定済み: 2026-12-22。CMS 全体で 1 つ持つ）

- [ ] CMS 全体のタイムゾーン設定を持つ（IANA のタイムゾーン名。既定は `Asia/Tokyo`）。`settings` テーブルに保存する（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）。管理画面で変えられるようにする
  > メモ: 変える API（`PATCH /api/settings`）と画面（`/settings`）は、Phase 1「メディア」の 1 ファイルの上限の設定で作ったものに足す（[ADR 0034](docs/decisions/0034-upload-limit-setting.md)）
- [ ] 管理画面の日時を、設定したタイムゾーンで表示する
  > メモ: Phase 1 の「タイムゾーンの設定を読めるようにする」のあとに行う
  > メモ: API キーの一覧に、発行日時と失効日時の列を足す（今は状態だけを出している）
- [ ] 管理画面: コンテンツの一覧に、日時の列と、日時での並べ替えを足す（[ADR 0029](docs/decisions/0029-content-list-table.md) の論点 2）
  > メモ: Phase 1 の「タイムゾーンの設定を読めるようにする」のあとに行う
- [ ] 予約公開の日時と「日時」のフィールドは、設定したタイムゾーンで入力を受け付け、UTC に変換して保存する（Temporal の `ZonedDateTime` を使う）。「日付」のフィールドは変換しない（[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > メモ: 「日時」のフィールドは Phase 1 で対応した。残りは予約公開の日時
- [x] 公開 API が返す日時の形式（UTC の ISO 8601 か、設定したタイムゾーンのオフセット付きか）を ADR で提案する
  > 対応: UTC の ISO 8601 で返す（[ADR 0016](docs/decisions/0016-public-api.md)）。サイトの側で表示用に変換する
- [ ] タイムゾーンの設定を変えても、保存済みの日時（UTC）は変わらず、表示だけが変わることをテストする

### 多言語対応（人間が決定済み: 2026-12-22。コンテンツと管理画面の両方）

- [x] 多言語コンテンツの設計を ADR で提案する（`contents` にロケールの列を持つか、翻訳を別の行・テーブルにするか。フィールドごとに翻訳の対象にするかを選べるか。使えるロケールと既定のロケールの設定）
  > 対応: [ADR 0018](docs/decisions/0018-i18n-and-timezone.md)。中身は `content_locales` にロケールごとに持つ。フィールドごとに翻訳する・しないは分けない。ロケールの一覧と既定のロケールは `settings` に持つ
- [ ] 使えるロケールの一覧と既定のロケールを、管理画面で設定できるようにする（中身のあるロケールは外せない。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > メモ: 保存できるロケールの形（今の `localeSchema` は BCP 47 の正規の形に限る）と、`defaultLocale` が `locales` に含まれることをどこで守るかを、このタスクで人間に確認して決める
  > メモ: 「中身のあるロケールは外せない」は読んでから書く順のチェックになるので、ロケールを外す操作と、そのロケールでの記事の保存が同時に起きるとすり抜けうる。着手するときに、この扱いを ADR で提案するかを検討する
- [ ] 公開 API でロケールを指定して取得できるようにする（`?locale=`。指定がなければ既定のロケール。翻訳がなければフォールバックせず、1 件は 404、一覧には含めない。レスポンスに `locale` を含める。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > メモ: 今は既定のロケールのほかの指定を 400 で断っている（`core/application/published-contents.ts`）。対応するときに、使えるロケールの指定を通すように変える
- [ ] 管理画面: ロケールを切り替えて入稿する UI（新しいロケールの中身は、既定のロケールの中身をコピーして始める。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
- [ ] 管理画面の UI 文言を i18n 化する（ライブラリは使わず、機能ごとの `messages.ts` に `{ ja, en }` を書き、英語のキーがそろっているかを型でチェックする自作の仕組み。既定は日本語で、まず英語を足す。UI の言語は編集者ごとに選べ、localStorage に保存する。[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
  > メモ: 仕組みは `src/shared/lib/i18n.ts` にある。ロケールを切り替えられるようにするとき、`errorMessage()`（`shared/lib/error-message.ts`）が中で今のロケールを読むままでよいか（`useMessages` で描く文言とずれないか）を見直す。辞書かロケールを引数で受けるか、`messageKey` だけを返して画面側で引く形に分ける
- [ ] 管理画面の日付・数値の表示を UI の言語に合わせる（`Intl` を使う）

### 公開 API のスケール対策

- [ ] GET レスポンスに `Cache-Control` を付ける（どの環境でも CDN で効く基本の層）
- [ ] 公開 API のキャッシュの持ち方を決めて実装する（キャッシュは機能より優先度が低いので後回しにする。2026-12-23 に人間が決定）
  > 候補: (1) いまの設計どおり Cache API を `ResponseCache` アダプタで使う。データセンターごとのキャッシュなので、公開・更新時に全体を消す方法（キーに世代番号を入れる／Purge API など）が別に要る（[ADR 0007](docs/decisions/0007-adapter-interfaces.md)）。(2) Workers Caching（Worker の前に置くキャッシュ。wrangler の `cache.enabled` と `Cache-Control`・`Cache-Tag` ヘッダーで制御し、`ctx.cache.purge({ tags })` で消す）。データセンターをまたいで共有され、ヒット時は Worker が動かない。Cloudflare は新しい Worker にはこちらを勧めている。選ぶと `ResponseCache` アダプタが要らなくなる可能性がある（ADR 0007 と architecture.md の変更になる）。削除はキャッシュを持つ Worker の中からしかできないようなので、admin-worker から public-worker のキャッシュを消す方法も確かめる
  > 決め方: ADR で提案し、人間が決める
- [ ] 公開・更新・削除の時点で該当するキャッシュを削除する（上で決めた方法で）
- [ ] D1 のリードレプリカ（Sessions API）を有効にする
- [ ] WAF / Rate Limiting を設定する
- [ ] 公開 API の CORS: 管理画面で許可するオリジンを設定でき、そこからだけ許可する（MVP では許可しない。設定は `settings` に置く。[ADR 0016](docs/decisions/0016-public-api.md)、[ADR 0018](docs/decisions/0018-i18n-and-timezone.md)）
- [ ] 返すフィールドを選ぶ機能（`fields`）（[ADR 0016](docs/decisions/0016-public-api.md)）
- [ ] 絞り込み・並べ替えを作る前に、値がないときの既定値の持ち方を見直す。今は、記事を書き換えずに公開 API が読むときに合成する（[ADR 0011](docs/decisions/0011-domain-model.md) の論点 5）。そのままだと、クエリや生成カラムの側にも同じ「なければ既定値」を書くことになる。合成を続けるか、記事に書き込む方式に変えるかを人間が決める（本番のデータがない間なら、移行の手間なく変えられる）
  > 決定: [ADR 0033](docs/decisions/0033-required-field-default.md) の論点 1 で、読むときに補うと決めた（2026-12-28）
- [ ] フィルタ・ソート（生成カラム + インデックスを使う）。フィールドは管理画面で自由に作るので、生成カラムを足すには実行中にテーブルの定義を変えることになる。その扱いを ADR で決める（MVP の並べ替えは日時だけ。[ADR 0014](docs/decisions/0014-db-design.md)）

### 入力 UI の拡充

- [ ] マルチセレクトボックス
- [ ] リッチテキストのフィールド（[ADR 0021](docs/decisions/0021-rich-text.md)）
  - [ ] 管理画面: Tiptap のエディタ（ヘッドレス。ツールバーは shadcn/ui で作る）。使える要素は段落・見出し（h2〜h4）・箇条書き・番号付きの箇条書き・引用・コードブロック・区切り線・画像と、太字・斜体・取り消し線・インラインコード・リンク
  - [ ] 画像の要素: メディア一覧から選び、メディアの ID と alt を持つ。`media_usages` に記録する
  - [ ] 保存のときに、JSON が決まった要素だけでできているかを Valibot で検証する。リンクは `http:`・`https:`・`mailto:`・相対パスだけを許す
  - [ ] JSON から HTML を作る純粋な関数を `core/domain` に書く（Tiptap に依存しない。管理画面のプレビューでも使う）
  - [ ] 公開 API: HTML の文字列を既定で返し、`?richText=json` で JSON を返す
- [ ] 表・外部の埋め込み（YouTube など）の要素を、要望を見て足す（[ADR 0021](docs/decisions/0021-rich-text.md)）
- [ ] 「Markdown」のフィールドの種類（テキストエリアとプレビュー。保存は Markdown の文字列）を、要望を見て足す（[ADR 0021](docs/decisions/0021-rich-text.md)）
- [ ] コンテンツ参照（別コレクションへのリレーション）
- [ ] 画像のリサイズはアップロード前にブラウザ側で行う（Workers 内では変換しない）
  > メモ: できたら、コンテンツの一覧の画像の列を、はじめから出すかを見直す（今は選んだときだけ出す）
- [ ] 大きなファイル（動画など）を扱うなら、署名付き URL での直接アップロードを ADR で検討する（R2 の S3 API のアクセスキー・CORS・あとからの確認・残ったファイルの掃除が要る。ADR 0007 の `Storage` の変更になる。[ADR 0015](docs/decisions/0015-admin-api.md)）

### Webhook（後回し。Queues と Cloudflare Workflows は使わない。人間が決定済み: 2026-12-22）

- [ ] 保存・公開・削除の時点で Webhook を送る（送り方は作るときに決める。候補: 保存と同じ `batch` で送信待ちを D1 に記録して Cron で送る／`waitUntil` に当たる小さなアダプタを足してすぐ送る。[ADR 0007](docs/decisions/0007-adapter-interfaces.md) の「Queue を持たない理由」）
- [ ] 10tera.dev の再ビルドを起動できることを確認する（10tera.dev が SSG の場合）
- [ ] 送信履歴テーブル（`webhook_deliveries`: 状態、試行回数、次回の再送時刻、最後のエラー）
- [ ] 送信に失敗したら指数バックオフで再送する。再送は Cron Triggers が履歴テーブルから拾って行う（Node 版ではタイマーで同じ処理を呼ぶ）
- [ ] 再送の上限に達したら失敗として記録し、管理画面に表示する
- [ ] 管理画面: 送信履歴の一覧と手動での再送
- [ ] Webhook に HMAC 署名を付け、受け取り側で検証できるようにする

### 下書きプレビュー

- [ ] プレビュー用トークンを発行し、下書きを取得できる API を用意する
- [ ] 管理画面からプレビュー URL を開けるようにする

### 変更履歴

- [ ] 保存ごとに `content_histories` にスナップショットを記録する
- [ ] 管理画面: 変更履歴の一覧・差分表示・過去バージョンへのロールバック
- [ ] 削除したコンテンツのゴミ箱を作るかを決める（MVP では完全に削除する。[ADR 0011](docs/decisions/0011-domain-model.md)）

### 環境の分離とスキーマの移行（人間の指示: 2026-12-26）

- [ ] 本番と検証を分けてデプロイできるようにする（wrangler の環境ごとに Worker・D1・R2 を分け、手順を書く。CMS の中に「環境」は作らない。有料のリソースの追加や本番の操作は人間が行う）
- [ ] コレクションの定義（スキーマ）を、ある環境から別の環境へ移せるようにする（設計は ADR で提案する）。JSON に書き出し、読み込むときに差分（追加・変更・削除）を表示して、確認してから反映する。公開中の記事と食い違う変更は、画面の編集と同じ規則で拒否する（上の Phase 1「公開中の記事と食い違うスキーマの変更を拒否する」が先）。環境ごとに内部の ID が違うので、コレクション名とフィールドの ID で対応付ける（名前を変えたコレクションの扱いは設計で決める）。記事と画像は移さない。テーブル構造のマイグレーション（`packages/db/migrations`）とは別のもの

### 開発者体験

- [ ] スキーマから TypeScript の型を生成する CLI
- [ ] 公開 API の型付きクライアント SDK（`@kiji/client`）
- [ ] API キーの範囲（コレクションごと）と有効期限（[ADR 0011](docs/decisions/0011-domain-model.md)）
- [ ] フィールドの ID を後から変えられるようにするかを、要望を見て決める（MVP では変えられない。[ADR 0011](docs/decisions/0011-domain-model.md) の論点 2）
- [ ] OpenAPI ドキュメントの出力（`hono-openapi` + Valibot。Standard Schema 経由）
- [ ] 管理画面に公開 API の仕様書の画面を追加する（人間の指示: 2026-12-26）。サイトの開発者が、管理画面で、エンドポイント・認証・クエリ・エラーと、コレクションごとのレスポンスの形を確かめられるようにする。画面の内容と、上の OpenAPI の出力を元にするかは、作る前に人間に確認する

---

## Phase 3: 普及に向けて

### 導入体験

- [ ] Deploy to Cloudflare ボタン（D1 / R2 / Worker を一括で作成する）
- [ ] `npm create kiji` によるセットアップ CLI
- [ ] 初回起動時のセットアップウィザード

### 移行・連携

- [ ] microCMS からのインポートツール（スキーマとコンテンツ）
  > メモ: 1 回のリクエストでまとめて記事を作ると、UUID v7 も作成日時も同じミリ秒になり、作った順に並ばない（Phase 1「DB 設計」の UUID v7 のタスク）。元の順を保つ必要があれば、ID の生成にカウンタを入れるか、並べ替えの列を持たせるかを、着手するときに決める
- [ ] フレームワーク別のスターター（Next.js / Astro / Nuxt）

### チーム利用

- [ ] 役割（管理者 / 編集者 / 閲覧者）の使い分けを始める。`can()` の中身と役割の種類を増やす（[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] 役割を使い始めた時点ですでにいる編集者は管理者のまま、それ以降に初めて来た人は編集者から始める。管理者が役割を変える画面（[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] 管理画面: `GET /api/me` のできる操作の一覧を見て、ボタンを出し分ける（[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] kiji の中で編集者を「無効にする」操作（Access で外すのとは別に、すぐ止められるようにする。[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] 管理者がいなくなったときに取り戻す手段（環境変数で管理者を指定する、など）を検討する（[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] コレクションごとの権限の制限が要るかを、要望を見て決める（[ADR 0020](docs/decisions/0020-permissions.md)）
- [ ] 権限チェックは Worker 側で行う（画面でボタンを隠すだけにしない）

### その他

- [ ] 日本語全文検索（FTS5 + bigram、または Pagefind）
- [ ] ドキュメントサイト（日本語）
- [ ] ライセンスの決定

---

## Phase 4: Cloudflare 以外への対応（需要が見えてから。[ADR 0012](docs/decisions/0012-portability.md)）

Cloudflare を第一にしつつ、AWS・Google Cloud・Docker も正式サポートの目標にする。最初は組み合わせを 1 つ（Docker・SQLite のファイル・ローカルのディスク・プロキシの認証など）に絞って作り、順に広げる。

- [ ] `packages/adapter-node`
  - [ ] libSQL → `Database`（SQLite のファイル・自分で立てた `sqld`・Turso。better-sqlite3 は同期の API で `batch` がないので使わない。ADR 0007）
  - [ ] S3 互換ストレージ（AWS S3・Cloud Storage・R2・MinIO）とローカルのディスク → `Storage`
  - [ ] メモリまたは Redis → `ResponseCache`
  - [ ] プロキシの JWT の検証（Cloudflare Access・Google Cloud の IAP・AWS の ALB の OIDC）→ `Auth`。ADR 0009 の検証をほかのプロキシにも使える形に広げる
    > メモ: `editors.auth_id` はどの認証基盤の `sub` かを記録していないので、使うプロキシを切り替えると同じ人が別の編集者として登録される。切り替えに対応するなら、発行元（issuer）を記録するか、メールアドレスで既存の編集者に結び付ける手順を用意する
  - [ ] 組み込み認証（パスワード + セッション）→ `Auth`。前段にプロキシを置けない環境（Docker 単体など）のために、プロキシの認証のあとで足す
- [ ] `apps/node-server`: 常駐するサーバー（Hono の Node アダプタ）と Lambda（Hono の `handle()`）の両方の入口を持つ
- [ ] `node-server` の部品（DB・ストレージ・認証）を環境変数で選べるようにし、起動時に Valibot で検証する
- [ ] 管理画面を API と一緒に返す配置と、CDN とオブジェクトストレージに分ける配置の両方に対応する。どちらでも管理画面と API は同じドメインにそろえる（CDN で `/api/*` を API に回す）
- [ ] Docker イメージ
- [ ] デプロイの雛形と手順書: `deploy/docker`・`deploy/aws`・`deploy/gcp`
  - [ ] AWS・Google Cloud の中に `sqld` を立てる手順（EC2・ECS の EBS、Compute Engine・GKE の Persistent Disk）
  - [ ] 共有ファイルシステム（EFS・Filestore・Cloud Storage FUSE）の上に SQLite を置く構成は使えないと明記する
  - [ ] バックアップの手順（Litestream で S3・Cloud Storage に複製する、など）
- [ ] アダプタごとの共通テスト（同じテストスイートを各アダプタで実行し、CI で流す）

---

## 未決事項

- [ ] 管理画面を TanStack Start の SPA モードにするか、Vite + TanStack Router にするか
- [ ] リッチテキストの保存形式（Markdown / Tiptap の JSON / HTML）
- [ ] ライセンス

---

## 保留（Workflows を使わずに実現する方法が未定のもの。積むだけ）

時間のかかる処理や、Worker 1 回の実行の制限（CPU 時間・サブリクエスト数）を超える処理。Cloudflare Workflows は使わない方針なので、着手する前に実現方法を提案（ADR）して人間が決める。チャンクに分けて Cron で少しずつ進める方式が候補。

- [ ] microCMS からの大量インポート（数千〜数万件）
- [ ] スキーマ変更時の既存コンテンツの一括変換
- [ ] 一括公開・一括削除などの大量操作
- [ ] D1 の全データのエクスポート・バックアップ（R2 への書き出し）

---

## 最後に

- [ ] Renovate を導入し、依存の更新 PR を自動で作る（CI の verify が通るものだけをマージ対象にする）
