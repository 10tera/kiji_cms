# 0008: 管理画面を Vite + TanStack Router で作るか、TanStack Start の SPA モードで作るか

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-23
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-23、会話で決定）
- 関連: TODO.md「リポジトリ構成」の `packages/admin-ui`・`apps/admin-worker`、[docs/architecture.md](../architecture.md) の「技術スタック」「Next.js をやめる理由」「未決事項」、[ADR 0002](0002-tooling-and-admin-ui-stack.md)

## 背景

**決めてほしいこと:** 管理画面 SPA（`packages/admin-ui`）を、素の Vite と TanStack Router で作るか、TanStack Start の SPA モードで作るか。

architecture.md では、管理画面を SSR のない React の SPA にし、静的アセットとして配信すると決めている。Server Functions は使わず、API はすべて Hono（`api-admin`）に置く。ルーティング・データ取得・フォームには TanStack Router / Query / Form を使う。ただし、その土台を Start にするかどうかは「未決事項」のまま残っている。`packages/admin-ui` を作るには、ビルドの形（Vite の設定、エントリポイント、出力の形）を先に決める必要がある。

前提として、管理画面と `api-admin` は同じ Worker（`apps/admin-worker`）から配信する予定である。静的アセットは Workers Static Assets で返し、`/api/*` だけを Worker のコード（Hono）に回す。

## 選択肢

### A: TanStack Start の SPA モード

`@tanstack/react-start` の Vite プラグインに `spa: { enabled: true }` を指定する。ビルド時に Start がシェル（`/_shell.html`）をプリレンダーし、見つからないパスはそのシェルに書き換える。

- 長所:
  - Cloudflare の公式ガイドがあり、`@cloudflare/vite-plugin` と組み合わせる手順がまとまっている
  - `<head>` の管理（ページごとのタイトルなど）や、ルートの規約が Start に揃っている
  - 後から一部のページだけ SSR やプリレンダーにしたくなったとき、同じ土台のまま移れる
- 短所:
  - Start はサーバーを含むフレームワークで、SPA モードでもビルドの途中でサーバーを起動してシェルをプリレンダーする。kiji で使わない機能（SSR、Server Functions、サーバーのエントリポイント）がビルドと依存に入ってくる
  - Server Functions を「使わない」ことを、コードレビューと境界チェックで守り続けなければならない。手元にあれば、AI も人も使ってしまいやすい
  - Worker のビルドが Start のプラグインと結びつくので、Start を更新するたびに、管理 API を含む `admin-worker` 全体が影響を受ける
  - 将来の Node 対応（`apps/node-server`）でも、Start のサーバーをどう扱うかが問題になる

### B: Vite + TanStack Router（推奨）

素の Vite（`@vitejs/plugin-react`）に、TanStack Router のファイルベースのルーティング（`@tanstack/router-plugin`）を加える。ビルドの出力は `index.html` と JS・CSS だけになる。`apps/admin-worker` はこれを Workers Static Assets で配信する（`not_found_handling: "single-page-application"`。`/api/*` は `run_worker_first` で Hono に回す）。

- 長所:
  - 出力がただの静的ファイルなので、どこからでも配信できる（Workers Static Assets、将来の Node サーバー、ほかの CDN）。移植性の方針に合う
  - サーバー側のコードがそもそも存在しないので、「Server Functions を使わない」という不変条件を構造で守れる
  - `admin-worker` のビルドに Start が関わらず、Worker の中身は Hono アプリだけになる
  - ルーティング・型安全なリンク・`loader` と TanStack Query の連携など、使いたい機能は TanStack Router だけで揃う。依存とビルドの手順が少ない
- 短所:
  - `<head>` の管理や、ルートの規約（エラー・404・ローディングの置き場所など）を、自分たちで決めて書く必要がある
  - 後から SSR やプリレンダーが欲しくなったら、Start へ移す手間がかかる。ただし、Start は TanStack Router の上に作られていて、ルートのファイルはほぼそのまま使えるので、移すコストは大きくない
  - Cloudflare の公式ガイドの対象外なので、`admin-worker` の設定は自分たちで書いて確かめる（Workers Static Assets の SPA 設定自体は公式に文書化されている）

## 推奨案（提案者の意見）

**B（Vite + TanStack Router）を推す。**

- 管理画面は認証の裏にあり、SSR もプリレンダーも要らない（architecture.md の「Next.js をやめる理由」）。Start を選ぶ理由のほとんどはサーバー側の機能で、kiji ではそれを使わないと決めている
- Server Functions を使わない、API は Hono に置く、という方針を、規約ではなく構造で守れる。AI が実装を進める体制では、使ってはいけない機能が手元にないほうが安全である
- 出力が静的ファイルだけになり、`admin-worker` のビルドと、将来の Node 対応（`apps/node-server`）に Start が関わらない
- 管理画面を静的アセットとして配信すれば、Worker を起動しないので、無料枠のリクエスト数も消費しにくい（architecture.md の「スケール」の方針と同じ）

推奨案の弱点：
- `<head>` の管理やルートの規約は自分たちで用意する。管理画面ではページのタイトルを変える程度で足りるので、TanStack Router の `head`（`HeadContent`）か `document.title` で済むと見ている
- 将来、たとえばログイン画面だけを事前に描画したくなったら、Start への移行を検討することになる

## 決定（人間が記入）

**B（Vite + TanStack Router）を採用する**（2026-12-23、10tera が会話で決定）。

- 一度 A（TanStack Start の SPA モード）に決めたが、同じ日のうちに B に変えた
- 管理画面のビルドの出力は静的ファイル（`index.html` と JS・CSS）だけにする。TanStack Start は使わない
- `apps/admin-worker` は、`admin-ui` のビルド出力を Workers Static Assets で配信する（`not_found_handling: "single-page-application"`）。`/api/*` だけを `run_worker_first` で `createAdminApp` に回す

提案の時点では、A の短所に「Start のエントリポイントと Hono アプリを同じ Worker にまとめる方法を自分たちで考える必要がある」と書いていた。しかし、Start は Worker のエントリポイントを自分で書けるので、パスで振り分けるだけで済む。そのため、この点は短所から外した。A と B の差は、まとめやすさではなく、使わないサーバー側の仕組みを抱えるかどうかにある。

## 影響

- B が承認された場合
  - `packages/admin-ui` に、Vite（`@vitejs/plugin-react`）、`@tanstack/react-router`、`@tanstack/router-plugin`、`@tanstack/react-query`、`@tanstack/react-form` を入れる（いずれも TODO.md と architecture.md に書いてあるライブラリと、その Vite 用のプラグイン）。React Compiler・Tailwind CSS v4 は ADR 0002 のとおり入れる
  - `apps/admin-worker` は、`admin-ui` のビルド出力を Workers Static Assets で配信し、`/api/*` だけを `createAdminApp` に回す
  - architecture.md の「技術スタック」の管理画面の行を「Vite + TanStack Router の React SPA」に直し、「未決事項」から消す。「TanStack Start を使う場合も〜」の段落は、Start を使わない理由に書き換える
- A が承認された場合
  - `@tanstack/react-start` を入れ、Start の Worker のエントリポイントと `api-admin` を同じ Worker にまとめる方法を、`apps/admin-worker` のタスクで決める
  - Server Functions（`createServerFn`）の import を `scripts/check-boundaries.sh` で検出するチェックを足す
- どちらの場合も、管理画面の UI 文言の i18n ライブラリは、別の ADR（TODO.md「多言語対応」）で決める
