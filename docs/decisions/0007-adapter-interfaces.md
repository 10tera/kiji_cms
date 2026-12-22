# 0007: アダプタのインターフェースと、API パッケージへの渡し方

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-22
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-22、会話で決定）
- 関連: TODO.md「アダプタのインターフェース（`packages/core`）」「リポジトリ構成」の `packages/api-admin`・`packages/api-public`、[docs/architecture.md](../architecture.md) の「移植性（アダプタ方式）」

## 背景

**決めてほしいこと:**
1. アダプタを API パッケージにどう渡すか。
2. 5 つのアダプタ（Database / Storage / Cache / Auth / Clock）のインターフェースの形。

`Queue` は持たない。Queues は基本的に使わず、Webhook も後回しにすると決めたため（2026-12-22、人間が決定）。詳しくは下の「Queue を持たない理由」に書く。

`core` と各 API パッケージは、Cloudflare のバインディング（`env.DB` など）に直接触れない。その代わりに、Worker のエントリポイントでアダプタを組み立てて `createAdminApp(adapters)`・`createPublicApp(adapters)` に渡す。ここまでは docs/architecture.md で決まっている。

一方、`adapters` の中身と各インターフェースの形は決まっていない。このままでは `packages/api-admin`・`packages/api-public` と、アダプタの実装（`packages/adapter-cloudflare`）に着手できない。

## 決めること 1: 渡し方

### A: アダプタを 1 つのオブジェクトにまとめ、リクエストごとに組み立てて渡す

```ts
// packages/core
export interface Adapters {
  database: Database;
  storage: Storage;
  cache: Cache;
  auth: Auth;
  clock: Clock;
}

// apps/public-worker（architecture.md の例と同じ形）
export default {
  fetch: (req, env, ctx) =>
    createPublicApp(createCloudflareAdapters(env, ctx)).fetch(req),
};
```

- 長所:
  - docs/architecture.md の例とそのまま合う。
  - テストでは、偽物のアダプタを渡すだけで API を動かせる。
  - API パッケージは `Adapters` の型にだけ依存する。
- 短所:
  - Hono アプリをリクエストのたびに作り直す。ルートを登録するだけなので軽いと見込んでいるが、計測はしていない（実装したら計測する）。

### B: アプリは 1 度だけ作り、アダプタは Hono のミドルウェアでリクエストごとに `c.var` に入れる

- 長所:
  - アプリを作り直さない。
- 短所:
  - アダプタを入れ忘れても、型では気づけない（`c.var` の型を宣言すれば補完は効くが、入れたかどうかまでは分からない）。
  - テストのたびにミドルウェアを組む必要がある。
  - docs/architecture.md の例と形が変わる。

### 推奨: A

architecture.md の形のままで、テストもしやすいので、A を推奨する。作り直しの費用が問題になったら、A のまま「env ごとにアプリをキャッシュする」形に変えられる。そうしても、API パッケージ側のコードは変わらない。

## 決めること 2: 各インターフェースの形

すべて `packages/core` の `src/domain/` に置く。Cloudflare の型は使わない。

### Database

```ts
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type * as schema from "@kiji/db";

export interface Database {
  // 読み取りと、1 文で済む書き込みに使う
  db: BaseSQLiteDatabase<"async", unknown, typeof schema>;
  // 複数の書き込みをまとめて実行する（D1 の batch。途中で失敗したらすべて取り消される）
  batch(queries: [BatchItem, ...BatchItem[]]): Promise<unknown[]>;
}
```

- **選択肢 D1: Drizzle をそのまま渡す（上の形。推奨）**
  - 長所:
    - クエリを Drizzle で直接書ける。リポジトリ層の実装を、環境ごとに書き分けずに済む。
    - D1 と libSQL は、どちらも Drizzle の非同期の SQLite で、`batch` を持っている（型を確かめた）。
  - 短所:
    - **better-sqlite3 は同期の API で `batch` もないので、そのままでは使えない**。docs/architecture.md の表では、Node アダプタの候補に挙げている。Node 版は libSQL（ローカルファイルも使える）に絞ることを提案する。
    - `BaseSQLiteDatabase` には `transaction()` もある。対話的トランザクションを使わないという不変条件は、型では守れない。lint かレビューで防ぐ。
- **選択肢 D2: リポジトリごとのインターフェース（`ContentRepository` など）にする**
  - 長所:
    - DB の種類を完全に隠せる。
  - 短所:
    - リポジトリを足すたびに、アダプタごとの実装が要る。SQLite に限ると決めている（architecture.md）ので、隠す利点が小さい。

### Storage（S3 互換の形。architecture.md で決まっている）

```ts
export interface Storage {
  put(key: string, body: ReadableStream | ArrayBuffer, options: { contentType: string }): Promise<void>;
  get(key: string): Promise<{ body: ReadableStream; contentType: string; size: number } | null>;
  delete(key: string): Promise<void>;
}
```

- **署名付き URL は、このインターフェースに入れないことを提案する。**
  - R2 のバインディングは署名付き URL を作れない。作るには S3 互換 API の認証情報が要り、シークレットが増える。
  - 代わりに、メディアは Worker のルート（`/media/:key`）が `get` して返す。
  - 必要になったら `signedUrl?` を省略可能なメソッドとして足す。

### Cache

```ts
export interface Cache {
  get(key: string): Promise<Response | null>;
  put(key: string, response: Response): Promise<void>;
  delete(key: string): Promise<void>;
}
```

- **注意: Cloudflare の Cache API は、データセンターごとのキャッシュ**である。`delete` は、そのリクエストを受けたデータセンターのキャッシュしか消せない。
  - そのため、「公開・更新したらキャッシュを消す」（architecture.md「公開 API のキャッシュ」）はこのままでは成り立たない。
  - 消し方（キーに更新の世代番号を入れて古いキャッシュを使わなくする方法や、Cloudflare の Purge API）は、別の ADR で決めることを提案する。
  - このインターフェースは、どの消し方を選んでも使える最小の形にしてある。

### Queue を持たない理由

- Queues は基本的に使わない（2026-12-22、人間が決定）。
- 非同期の処理が必要になる場面は、Webhook の送信くらいしかない。その Webhook も MVP から外し、後回しにした。
- Webhook を作るときに、送り方を決める。候補は次の 2 つ。
  - 保存と同じ `batch` で送信待ちを D1 に記録し、Cron で送る（アダプタは要らない）。
  - `ctx.waitUntil` に当たる小さなアダプタを足して、すぐ送る。

### Auth

```ts
export interface Editor { id: string; email: string }

export interface Auth {
  // 認証できなければ null。権限の判定は core のサービスで行う
  authenticate(request: Request): Promise<Editor | null>;
}
```

- `id` は Access の JWT の `sub`、`email` は `email` クレームから取る。
- 編集者の役割（管理者・編集者など）は DB に持つ。役割の設計は Phase 1 の「管理系の認証」で決める。

### Clock

```ts
export interface Clock {
  now(): Temporal.Instant;
}
```

- TODO.md と ADR 0005 のとおり。テストでは時刻を固定した偽物を渡す。

## 推奨案（提案者の意見）

- **渡し方は A、Database は D1（Drizzle をそのまま渡す）、そのほかは上の形（Queue は持たない）**を推奨する。
- 理由:
  - SQLite に限るという決定済みの方針に合わせて、抽象化を最小にした。こうすると、Cloudflare 版を作る手間を増やさずに、Node 版（libSQL）への道も残せる。
  - インターフェースはどれも小さくしてある。Node アダプタを作るときの実装量が少なく、アダプタごとに同じテストを流すのも簡単になる。

推奨案の弱点:
- better-sqlite3 は使えなくなる。docs/architecture.md の表から外す必要がある。
- `transaction()` を使えてしまうので、型ではなくレビューで防ぐことになる。
- Cache の消し方が決まっていないので、公開 API のキャッシュはこの ADR だけでは完成しない。

## 決定（人間が記入）

推奨案を採用する（10tera、2026-12-22）。

- 渡し方は A（`Adapters` をリクエストごとに組み立てて `createAdminApp`・`createPublicApp` に渡す）。
- Database は D1 案（Drizzle の非同期 SQLite をそのまま渡し、複数の書き込みは `batch` でまとめる）。対話的トランザクション（`transaction()`）は使わない。読んだ結果で書き込みを変える処理は、条件付きの UPDATE による楽観ロックで行う。
- Storage・Cache・Auth・Clock は上の形にする。Queue は持たない。
- 追記（2026-12-22、10tera の指示）: 実装では `Cache` の型名を `ResponseCache` にした。Web 標準のグローバルな `Cache` 型と名前が重なり、import を書き忘れても型エラーにならないため。`Adapters` のプロパティ名は `cache` のまま。

## 影響

- `packages/core` に `src/domain/` の型と、`Adapters` を作る。最初の中身になるので、このとき `src/` と `tsconfig.json` も作る。
- `packages/core` は、`@kiji/db`（スキーマの型）と `drizzle-orm` に依存する。
- docs/architecture.md の「移植性」の表で、Node アダプタの Database を「libSQL（Turso・ローカルファイル）」に直す（better-sqlite3 を外す）。
- 追加で必要になる ADR：公開 API のキャッシュの消し方。
- 変えるときのコスト：
  - インターフェースは `core` にだけあるので、形を変えると、アダプタの実装と呼び出し側（`core` のサービス）を直すことになる。
  - Node アダプタを作る前なら、Cloudflare アダプタ 1 つを直すだけで済む。
