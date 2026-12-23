# 0009: Cloudflare Access の JWT の検証方法

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-23
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-23、会話で決定）
- 関連: TODO.md「Cloudflare アダプタ」の「Cloudflare Access → `Auth`」、Phase 1「管理系の認証」、[ADR 0007](0007-adapter-interfaces.md)（`Auth` のインターフェース）、[docs/architecture.md](../architecture.md) の「セキュリティ」

## 背景

**決めてほしいこと:**
1. Access の JWT を、ライブラリ（`jose`）で検証するか、Web Crypto で自前で検証するか。
2. ローカル開発（`wrangler dev`）では Access を通らないが、そのときの認証をどうするか。

管理画面と管理 API（`admin.<domain>`）は Cloudflare Access で守る。そのうえで、Worker 側でも `Cf-Access-Jwt-Assertion` ヘッダーの JWT を検証すると決めている（architecture.md「セキュリティ」）。Access の設定ミスに備える多層防御と、誰が編集したかを記録するためである。`Auth` アダプタは `authenticate(request)` で JWT を検証し、`Editor`（`sub` と `email`）か `null` を返す（ADR 0007）。

検証の手順は Cloudflare の文書で決まっている。

- 公開鍵は `https://<チーム名>.cloudflareaccess.com/cdn-cgi/access/certs` から取る（JWKS。鍵は定期的に入れ替わる）
- 署名（RS256）を確かめ、`iss` がチームのドメインと一致すること、`aud` に Access アプリの AUD タグが入っていること、期限（`exp`）が切れていないことを確かめる

どちらの案でも、チームのドメインと AUD タグは Worker の環境変数（`wrangler.jsonc` の `vars`）で渡す。どちらも秘密の値ではないので、シークレットにはしない。

## 決めること 1: 検証の方法

### A: `jose` を使う（推奨）

`createRemoteJWKSet` で公開鍵を取り、`jwtVerify` で署名とクレームを確かめる。Cloudflare の文書の Worker の例も、この形で書かれている。

- 長所:
  - 署名アルゴリズムの取り違え（`alg` の書き換え）、鍵の入れ替え（`kid` で引き直す）、公開鍵のキャッシュ、時刻のずれの許容など、間違えやすいところをライブラリが扱う
  - 広く使われていて、セキュリティの修正も早い。依存パッケージを持たず、Web Crypto だけで動くので Workers でも Node でも使える（将来の Node 版の組み込み認証でも使い回せる）
  - Cloudflare の文書の例とそのまま対応するので、読み手が確かめやすい
- 短所:
  - 依存が 1 つ増える（TODO.md と architecture.md に書かれていない依存の追加）
  - バンドルが少し増える（使う関数だけが入る。管理 API の Worker なので、公開 API の速さには影響しない）

### B: Web Crypto で自前で検証する

JWKS を `fetch` し、`crypto.subtle.importKey` で RSA の公開鍵にして、`crypto.subtle.verify` で署名を確かめる。クレームの確認も自分で書く。

- 長所:
  - 依存が増えない
  - 必要なこと（RS256 とクレームの確認）だけを書くので、コードの量は 100 行程度で済む
- 短所:
  - セキュリティに直結するコードを自分たちで持つことになる。`alg` の確認漏れ、base64url の扱い、鍵の入れ替え時の引き直し、公開鍵のキャッシュの期限などを、すべて自分でテストしなければならない
  - AI が書いたこのコードが正しいかを、人間がレビューで確かめる負担が大きい

## 決めること 2: ローカル開発での認証

`wrangler dev` では Access を通らないので、`Cf-Access-Jwt-Assertion` ヘッダーが付かず、すべてのリクエストが 401 になる。

### X: 開発用の `Auth` を用意し、ローカルでだけ使う（推奨）

決まった編集者（例: `dev@localhost`）を返す `Auth` を `adapter-cloudflare` に置く。`apps/admin-worker` は、環境変数（例: `KIJI_DEV_AUTH=1`）が指定されていて、**かつ** リクエストのホスト名が `localhost`・`127.0.0.1` のときだけこれを使う。

- 長所: ローカルで管理画面と管理 API をそのまま触れる。本番の設定に `KIJI_DEV_AUTH` を誤って入れても、ホスト名の条件で本番では効かない
- 短所: 認証を素通りさせる経路がコードに存在する。ホスト名の判定を間違えると危険なので、テストで確かめる必要がある

### Y: ローカルでも本物の JWT を使う

`cloudflared access` などで取った JWT を、開発者が手でヘッダーに付ける。

- 長所: 認証を素通りさせる経路がコードに一切ない
- 短所: 開発のたびに Access の設定と JWT の取得が要る。ブラウザで管理画面を触るにはヘッダーを付ける拡張機能などが必要で、手間が大きい。AI が自律的に動作を確かめることも難しくなる

## 推奨案（提案者の意見）

**決めること 1 は A（`jose`）、決めること 2 は X（ローカルでだけ使う開発用の `Auth`）を推す。**

- 認証はセキュリティの要で、ここに自前のコードを持つ利点は小さい。`jose` は依存を持たず Web Crypto だけで動くので、Cloudflare ファーストと移植性の方針にも合う。Cloudflare の文書の例と同じ形なので、人間が正しさを確かめやすい
- ローカル開発で管理画面を動かせないと、AI も人間も動作を確かめられない。素通りの経路は、環境変数とホスト名の 2 つの条件がそろったときだけにし、テストで固定する

推奨案の弱点:
- `jose` の更新に追随する必要がある（Renovate などの依存の更新の仕組みはまだない）
- X は、ホスト名の判定に頼っている。`Host` ヘッダーはクライアントが決められるが、本番は Access を通ったリクエストしか Worker に届かず（`workers_dev: false`・`preview_urls: false`）、本番の設定には `KIJI_DEV_AUTH` を入れない。この 2 つが崩れない限り、本番で素通りにはならない

## 決定（人間が記入）

推奨案のとおり、**決めること 1 は A（`jose`）、決めること 2 は X（ローカルでだけ使う開発用の `Auth`）** を採用する（2026-12-23、10tera が会話で決定）。

決める前に、Worker 側の検証そのものを後回しにする案（当面は Access の保護と `workers_dev: false` などの設定だけに頼る）も話したが、architecture.md の方針どおり最初から検証することにした。

## 影響

- A の場合: catalog と `packages/adapter-cloudflare` に `jose` を足す。architecture.md の技術スタックにも書く
- B の場合: `packages/adapter-cloudflare` に JWKS の取得・キャッシュと RS256 の検証を書き、改ざん・期限切れ・`aud` 違い・`alg` 違い・鍵の入れ替えのテストを揃える
- X の場合: 開発用の `Auth` と、それを使う条件の判定を `apps/admin-worker` に書き、条件のテストを書く。`KIJI_DEV_AUTH` は `.dev.vars` などローカルの設定にだけ置き、`wrangler.jsonc` には書かない
- どちらの場合も、`wrangler.jsonc` の `vars` にチームのドメインと AUD タグを置く。実際の値は、人間が Access アプリを作ってから入れる（TODO.md Phase 1「管理系の認証」）
