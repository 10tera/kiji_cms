# 0012: 移植性（Cloudflare・AWS・Google Cloud・Docker）

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-24
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-24、会話で決定）
- 関連: TODO.md「設計フェーズ」の「移植性」、Phase 1、Phase 4、[ADR 0007](0007-adapter-interfaces.md)、[ADR 0009](0009-access-jwt-verification.md)、[docs/architecture.md](../architecture.md) の「目的」「移植性」「決定済み事項」

## 背景

**決めてほしいこと:** Cloudflare 以外の環境（AWS・Google Cloud・Docker）をどこまで目標にするか。そのとき DB・ランタイム・認証をどうするか。移植できていることをいつ確かめるか。

これまで architecture.md は「正式サポートは当面 Cloudflare のみ。コアは Cloudflare に依存させない」としていた。2026-12-24 に人間が「Cloudflare・AWS・Google Cloud で動かしたい」という希望を表明したので、その食い違いを解消する。DB の方針は「バックエンドの構成」「DB 設計」に効くので、その 2 つより先に決める。

この ADR も会話で論点ごとに決めたので、選択肢は論点ごとに書く。

## 論点と決定

### 1. 位置づけ

- 選択肢: (A) 今のまま。正式サポートは Cloudflare だけで、ほかは動かせる設計にしておくだけ／(B) Cloudflare を第一にしつつ、AWS・Google Cloud・Docker も正式サポートの目標にする（CI でテストし、デプロイの雛形と手順書を用意する。作る時期は Phase 4 のまま）（提案者の推奨）／(C) すべての環境を同じ重さで扱う
- **決定: B**。「Cloudflare で一番手軽な CMS」という強みは保つ。C は D1 や Access の手軽さを活かした作りを難しくするので採らない

### 2. DB

AWS にも Google Cloud にも SQLite のマネージドな DB はない。

- 選択肢: (A) SQLite 系だけ（D1・libSQL・SQLite ファイル）（提案者の推奨）／(B) SQLite 系と PostgreSQL の両方（スキーマとマイグレーションが 2 系統になり、DB まわりの保守がほぼ 2 倍）／(C) PostgreSQL だけ（Cloudflare では Hyperdrive 経由。D1 の無料枠で手軽に動く強みを失う）
- **決定: A**。PostgreSQL は、外部のサービス（Neon・Supabase など）を含めて対象にしない
- そのうえで、AWS・Google Cloud の中に DB を立てることも、外部の DB サービスを使うこともできるようにする

| 環境 | DB |
|---|---|
| Cloudflare | D1 |
| VM・Docker | ディスク上の SQLite ファイル、または自分で立てた libSQL のサーバー（`sqld`） |
| AWS の中に立てる | `sqld` を EC2（EBS）や ECS（EBS のボリューム）で動かし、アプリ（Lambda・ECS など）から HTTP でつなぐ |
| Google Cloud の中に立てる | `sqld` を Compute Engine（Persistent Disk）や GKE で動かし、アプリ（Cloud Run など）から HTTP でつなぐ |
| 外部の DB サービス | Turso（libSQL。つなぎ先の URL とトークンを変えるだけ） |

- 共有ファイルシステム（EFS・Filestore・Cloud Storage FUSE）の上に SQLite のファイルを置く構成は、ロックが正しく効かず壊れるおそれがあるので、使えない構成として手順書に明記する
- `sqld` や SQLite ファイルは 1 台で動かすので、バックアップの手順（Litestream で S3・Cloud Storage に複製する、など）を手順書に書く
- サービス（application 層）は Drizzle に直接触れず、domain に置くリポジトリのインターフェースだけを使う。Drizzle を使うのは infrastructure 層のリポジトリの実装だけにする。[ADR 0007](0007-adapter-interfaces.md) の「`Database` は Drizzle をそのまま渡す」形は、infrastructure 層の中でだけ使う。具体的な分け方は「バックエンドの構成」のテーマで決める

### 3. ランタイムの分け方

- **決定（提案者の推奨どおり）: 次の 3 段で選ぶ**

| 段 | 何を選ぶか | 中身 |
|---|---|---|
| (1) ランタイム | どのアプリを使うか | Workers 版（`apps/admin-worker`・`apps/public-worker`）か、それ以外すべてを受け持つ `apps/node-server` か。`node-server` は、常駐するサーバー（ECS・Cloud Run・VM・Docker）と Lambda（Hono の `handle()`）の両方の入口を持つ |
| (2) 部品 | `node-server` の環境変数で選ぶ（起動時に Valibot で検証する） | DB（SQLite ファイル・`sqld`・Turso）、ストレージ（S3・Cloud Storage（S3 互換の API）・R2・ローカルのディスク）、認証（論点 4） |
| (3) 配置 | 管理画面をどこから返すか | API と一緒に返すか、CDN とオブジェクトストレージ（S3 と CloudFront、Cloud Storage と Cloud CDN）に分けるか |

- 1 つのアプリで全部を切り替えないのは、Workers のバンドルに Node 用のアダプタが入ってしまうのと、起動のしかたが違うため
- 管理画面と API は、どの配置でも同じドメイン（`admin.<domain>`）にそろえる。分けて置くときも CDN のパスの振り分け（`/api/*` を API に回す）で同じドメインにする。管理画面のコードを環境ごとに変えずに済み、CORS も要らず、ドメイン単位の認証（Access・IAP・ALB の OIDC）がそのまま使える
- 環境ごとの設定とデプロイの雛形は `deploy/aws`・`deploy/gcp`・`deploy/docker` に置く

### 4. Cloudflare 以外での認証

- 選択肢: (A) 前段のプロキシの認証に任せる（AWS は ALB の OIDC、Google Cloud は IAP、どこでも Cloudflare Access。どれもログインした人を JWT にしてヘッダーに付けるので、kiji はそれを検証する）／(B) kiji 自身にログインの仕組み（パスワードとセッション）を持たせる／(C) A を基本にし、B は前段にプロキシを置けない環境（Docker 単体など）のためにあとで足す（提案者の推奨）
- **決定: C**。パスワードやセッションの管理はセキュリティ上の責任が重いので、プロキシに任せられる環境を優先する。[ADR 0009](0009-access-jwt-verification.md) の Access の JWT の検証を、ほかのプロキシにも使える形に広げる

### 5. 移植できているかを、いつ確かめるか

- 選択肢: (A) Phase 4 まで何もしない／(B) Phase 1 のうちに、テスト用に libSQL（メモリ上の DB）の `Database` アダプタを作り、リポジトリのテストを D1（workerd）と libSQL の両方で流す（提案者の推奨）
- **決定: B**。インターフェースに Cloudflare の前提が紛れ込んでいないかを早く見つけられ、ふだんのテストも速くなる。依存に `@libsql/client` を足す

## 影響

- docs/architecture.md の「目的」「移植性」「決定済み事項」の「正式サポートは Cloudflare のみ」を、論点 1 の位置づけに書き換える。「移植性」の表の Node 側の DB・ストレージ・認証を、論点 2〜4 に合わせる
- TODO.md の Phase 1 に、libSQL のテスト用アダプタと、両方の DB でリポジトリのテストを流すタスクを足す。Phase 4 に、`node-server` の入口（常駐と Lambda）、環境変数での部品の選択、プロキシの JWT の検証、`sqld`・Turso、デプロイの雛形と手順書を足す
- 「バックエンドの構成」では、リポジトリのインターフェースを domain に置き、Drizzle を infrastructure 層に閉じ込める形を詰める
