# 0005: Temporal を使える環境と polyfill

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-22
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-22、会話で決定）
- 関連: TODO.md「日付・時刻: Temporal」、[0006](0006-node-26.md)（Node 26 に上げる）、[docs/architecture.md](../architecture.md) の「決定済み事項」（日付・時刻は Temporal で扱う）

## 背景

**決めてほしいこと:**
- 管理画面と Node 上のテストで、Temporal が使えないときにどの polyfill を使うか（あるいは使わないか）。
- 管理画面が対応するブラウザの範囲を、Temporal に合わせてどこまで絞るか。

日付・時刻は Temporal で扱うことが決まっている（2026-12-22）。kiji のコードが動く環境は 3 つあり、それぞれで Temporal がネイティブに使えるかを調べた。

| 環境 | ネイティブで使えるか | 確かめ方 |
|---|---|---|
| Workers（admin-worker・public-worker） | **使える**。`compatibility_date` を 2026-12-01 以降にする（それより前の日付なら `temporal` フラグを付ける） | workerd 2026-12-17 版を直接起動して確認した。結果は下に書く |
| 管理画面（ブラウザ） | **一部だけ**。Chrome・Edge 144 以降、Firefox 139 以降、macOS の Safari 27.3 以降は使える。**iOS の Safari はまだ使えない** | [caniuse](https://caniuse.com/temporal)（2026-11 時点のデータ） |
| Node（Vitest の単体テスト、ビルドのスクリプト） | **使えない**（Node 24.24.0 で `typeof Temporal` は `undefined`）。Node 26 では既定で使える | 手元で確認した |

**Workers での確認結果**
- 調べたのは workerd 2026-12-17 版（V8 16.0）。結果は次のとおり。
  - `compatibility_date = "2026-06-01"` でフラグなし：`Temporal is not defined`。
  - `"2026-06-01"` に `temporal` フラグを付けたとき：使える。
  - `"2026-12-01"` でフラグなし：使える。
- 使えた 2 つの場合では、次の動きを確かめた。
  - `Asia/Tokyo` への変換。
  - 夏時間の切り替わりをまたぐ計算（`America/New_York` で 1:30 の 1 時間後が 3:30 になる）。
  - うるう年の日付の計算。
  - `Date.prototype.toTemporalInstant`。
- 今リポジトリにある wrangler 4.101（workerd 2026-06-16）は、`temporal` フラグをまだ知らない。そのため、どの設定でも Temporal は使えない。wrangler を上げる必要がある（最新は 4.176.2）。
- 根拠は [Cloudflare の compatibility flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/)。既定で有効になる日付は 2026-12-01、フラグは `temporal` / `no_temporal`。

**Workers 側は polyfill がいらない。** 判断が必要なのは、管理画面（ブラウザ）と Node 上のテストの 2 か所だけである。

## 選択肢

### A: `temporal-polyfill` を、ネイティブの Temporal がないときだけ読み込む

[temporal-polyfill](https://github.com/fullcalendar/temporal-polyfill)（MIT、v1.0.9、2026-11 更新）。

- **管理画面**：起動時に `globalThis.Temporal` があるかを確かめる。ない場合だけ、`import("temporal-polyfill/global")` で動的に読み込む。
- **テスト**：Vitest の setup ファイルで、同じように読み込む（devDependency）。

- 長所:
  - 小さい。esbuild で最小化して gzip にすると約 20 KB（手元で計測）。
  - 動的に読み込むので、ネイティブで使えるブラウザ（Chrome・Firefox・新しい macOS Safari）では一切ダウンロードされない。
  - コードはどこでもグローバルの `Temporal` を書くだけでよい。ネイティブと polyfill を区別せずに済み、iOS Safari が対応したら polyfill を消すだけで終わる。
- 短所:
  - 依存が 1 つ増える（その中で `temporal-spec`・`temporal-utils` にも依存する）。
  - 既定の入口（`temporal-polyfill/global`）が対応する暦は `iso8601` と `gregory` だけ。`japanese`（和暦）などほかの暦で Temporal を使うには、より大きい `/full/` の入口が必要になる（和暦での表示だけなら、Temporal の暦を使わずに `Intl.DateTimeFormat("ja-JP-u-ca-japanese")` で足りる）。
  - ネイティブと結果が違う場面が、test262 の既知の失敗として公開されている。kiji に関係しそうなのは、`Intl.DateTimeFormat` での表示の細部だけ（タイムゾーンの別名の正規化、`hourCycle` の既定値、元号の文字列）。日時の計算そのもの（タイムゾーンの変換、夏時間、期間の計算）には既知の違いがない。ほかは、`chinese`・`dangi` の暦で日付が 1 日ずれる場合があること、±27 万年といった極端な年の表示、Temporal と関係のない `Intl` の古い挙動である。
  - 動的に読み込む分、Temporal を使う前に読み込みを待つ処理が 1 つ必要になる。

### B: `@js-temporal/polyfill` を使う

TC39 の提案チームによる [@js-temporal/polyfill](https://github.com/js-temporal/temporal-polyfill)（ISC、v0.5.1）。

- 長所:
  - 仕様を書いた人たちによる実装で、仕様どおりに動くことを重視している。
- 短所:
  - 大きい。最小化して gzip にすると約 47 KB で、A の 2 倍以上ある（手元で計測）。`jsbi` にも依存する。
  - 最後の更新が 2025-03 で、バージョンも 1.0 未満のまま。Stage 4 になった（2026-03）あとの仕様を追えているかが分からない。
  - グローバルに入れる仕組みが標準ではなく、`import { Temporal } from "@js-temporal/polyfill"` と書く必要がある。こう書くと、ネイティブがあっても polyfill のほうを使うことになる。

### C: polyfill を入れず、Temporal がネイティブで使えるブラウザだけを対象にする

- **管理画面**：Chrome・Edge 144 以降、Firefox 139 以降、macOS の Safari 27.3 以降に限る。それ以外のブラウザでは「対応していない」と表示する。
- **テスト**：Node 26 に上げるか、テストを Workers のランタイム上で動かすことでネイティブの Temporal を使う。

- 長所:
  - 依存が増えない。
  - ネイティブの実装だけを使うので、結果がずれる心配がない。
- 短所:
  - **iPhone・iPad から管理画面を使えなくなる**（iOS の Safari はまだ対応していない）。外出先から下書きを確認する、といった使い方ができなくなる。
  - macOS の Safari も、2026-12 に出たばかりの 27.3 以降に限られる。
  - テストを Node 26 にすると、ADR 0002 で決めた「Node 24 LTS」を変えることになる。Workers のランタイムで動かす方法（`@cloudflare/vitest-pool-workers`）を選ぶ場合は、それができるまで Temporal を使うコードのテストを書けない。

## 推奨案（提案者の意見）

**A（`temporal-polyfill` を、ネイティブの Temporal がないときだけ読み込む）を推奨する。**

- **使う人を限定しない**：日本では iPhone を使う人が多い。日本語を第一に考える CMS として、iOS から管理画面を開けないのは影響が大きい。
- **費用がかからない**：polyfill は、ネイティブで使えるブラウザでは読み込まれない。Workers 側はネイティブで動くので、Worker のサイズにも CPU 時間にも影響しない。無料枠で運用するという方針に合う。
- **やめやすい**：コードはグローバルの `Temporal` だけを使う。そのため iOS Safari が対応したら、polyfill の読み込みを消すだけで外せる。移植性も保てる。Node 26 にしている環境など、Cloudflare 以外の実行環境でもそのまま動く。
- **B ではなく A を選ぶ理由**：サイズが半分以下で、メンテナンスも続いているから。

推奨案の弱点:
- 依存が 1 つ増える。
- ネイティブと polyfill で、`Intl.DateTimeFormat` での表示の細部が違う可能性がある（上の A の短所）。対策として、日付を計算するロジックの単体テストは Workers のランタイム上でも流す。これは、TODO.md にある `@cloudflare/vitest-pool-workers` を入れれば実現できる。
- 管理画面の起動時に、ネイティブの Temporal がない環境でだけ、約 20 KB を余分に読み込む。

## 決定（人間が記入）

A を採用する（10tera、2026-12-22）。

- 同時に [0006](0006-node-26.md) で、開発と CI の Node を 26 に上げることも決めた。Node 26 では Temporal がネイティブに使えるので、A のうち「テスト」の部分（Vitest の setup で polyfill を読み込む）は行わない。polyfill を使うのは管理画面（ブラウザ）だけにする。
- サーバー側（Workers、Node 26）は、ネイティブの Temporal だけを使う。

## 影響

- **Workers**
  - wrangler（catalog）を、`temporal` フラグを知っている版（workerd 2026-12-01 以降を同梱した版）に上げる。
  - `apps/*` の `wrangler.jsonc` で、`compatibility_date` を 2026-12-01 以降にする。どの案を選んでも、これは必要になる。
- **型**：TypeScript 5.9 の `lib` には Temporal の型がない。次のどちらかで型を用意する（どちらでも、型の付け方は実装の詳細として決める）。
  - A を選んだ場合：`temporal-polyfill` に付いてくる型（`temporal-spec`）を使う。
  - それ以外：`@cloudflare/workers-types`、または tsgo（TypeScript 7）の `esnext` の型が対応したらそれを使う。
- **A を承認した場合に追加するタスク**
  - 管理画面を作るときに、`temporal-polyfill` を catalog に追加し、起動時に条件付きで読み込む処理を入れる（使う場所ができるまでは追加しない。先に入れると Knip が未使用の依存として検出する）。
  - iOS Safari が Temporal に対応したら polyfill を外すタスクを TODO.md に入れる。
  - （0006 で Node 26 にしたので、Vitest の setup での読み込みは不要になった）
- **C を承認した場合**：管理画面の対象ブラウザを docs/architecture.md に書き、テストの実行環境（Node 26 にするか Workers のランタイムにするか）を決める。
- **変えるときのコスト**：コードはグローバルの `Temporal` だけを使うので、案を変えても polyfill の読み込み方を変えるだけで済む（A と C は行き来しやすい。B だけは import の書き方が違う）。
