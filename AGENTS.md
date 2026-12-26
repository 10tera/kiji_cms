# AGENTS.md

このリポジトリは **実装を AI エージェント（Claude Code / Codex / Cursor など）が自律的に進め、設計と重要な方針は人間が決める** 体制で運用する。AI はこのファイルの手順に従って次の作業を選び、実装し、検証し、コミットして、CI が通れば main にマージする。設計判断や重要な判断が必要になったら、自分で決めずに人間の判断を待つ（「判断のルール」）。

## kiji とは

Cloudflare ファーストで、日本語を第一に考えたセルフホスト型ヘッドレス CMS（microCMS の代替）。管理画面とコンテンツは多言語にも対応する。Hono（API）、React SPA（管理画面）、D1 + Drizzle（DB）、R2（メディア）で作る。

## 最初に読むもの（毎セッション）

1. [docs/architecture.md](docs/architecture.md): 方針・構成・不変条件。**ここに反する実装はしない**
2. [TODO.md](TODO.md): タスク一覧。上から順に進める
3. [docs/decisions/](docs/decisions/): 過去の設計判断（ADR）
4. `git log --oneline -20`: 直前のセッションで何をしたか

## 自律開発ループ

1 タスクごとに次の手順を回す。

1. **タスクを選ぶ**: `pnpm next-task` で次の未完了タスクを表示する（`-n 5` で 5 件、`--summary` で進捗）
2. **理解する**: 関連するコードと architecture.md の該当箇所を読む。タスクが大きすぎる（1 コミットに収まらない）場合は、TODO.md でサブタスクに分割してから着手する
   - そのタスクに **未承認の設計判断** が含まれる場合（テーブル設計、API の形など）は、実装せずに「提案の手順」に従う
3. **実装する**: テストを先に書けるものはテストから書く
4. **検証する**: `pnpm verify` を実行し、すべて通るまで直す
5. **自己レビューする**: 差分を読み、下の「不変条件」と「完了の定義」を満たしているか確認する（Claude Code では `architecture-reviewer` エージェントを使える）
6. **TODO.md を更新する**: 終わったタスクを `- [x]` にする。作業中に見つけた追加タスクは該当する Phase に追記する
7. **コミットして PR を作る**: `origin/main` から切ったブランチに 1 タスク 1 コミットでコミットし（メッセージは下の規約に従う）、push して PR を作る
8. **マージする**: `bash scripts/merge-pr.sh <PR 番号>` を実行する。CI が失敗したら直して push し、もう一度実行する
9. **報告する**: 変更の要約・PR・検証結果・レビューの指摘と対応・自分で決めた実装の詳細のうち人間が知っておくべきものを報告する

コミット・push・PR の作成・マージに、人間の OK は要らない。守ること:

- main へのマージは `scripts/merge-pr.sh` だけで行う（CI がすべて成功した PR だけがマージされる）。`gh pr merge` を直接使わない。main に直接コミット・push しない
- 下の「判断のルール」の **「人間に聞いて決める（挙動と安全）」** に当たることは、コミットの前に聞いて、答えが出るまで待つ。設計の提案と重要方針は、それぞれの手順（ADR・BLOCKED）に従う
- CI の失敗の修正や main の取り込みは、同じ PR にコミットを足してよい
- 複数のエージェントが並列で進めるときは、質問を調整役に送り、調整役がメインのチャットで人間に聞く。調整役がいるときは、エージェントは PR の作成までを行い、マージは調整役が 1 本ずつ行う

### 完了の定義

- [ ] `pnpm verify` が成功する（lint / format / 型チェック / 境界チェック / テスト）
- [ ] 新しいロジックにはテストがある（純粋なロジックは単体テスト、API はリクエスト単位のテスト）
- [ ] 不変条件に反していない
- [ ] TODO.md のチェックが更新されている
- [ ] 設計判断が必要になった場合は、自分で決めずに ADR の提案を書いた（下の「判断のルール」）

### 詰まったとき

- 同じエラーで **3 回** 直せなかったら、そのタスクを止める
- TODO.md の該当タスクの直下に `> BLOCKED: 理由と試したこと` を書く（`pnpm next-task` はこのタスクを飛ばす）
- 依存しない次のタスクへ進む。依存するタスクしか残っていなければ、作業を終えて状況を報告する

## 判断のルール

**設計と重要な方針は人間が決める。** AI は実装の担当で、設計については選択肢と推奨案を「提案」するところまでを行う。

| 種類 | 例 | どうするか |
|---|---|---|
| **AI が決めてよい（実装の詳細）** | 関数名・変数名、ファイル内の構成、承認済みの設計の範囲内での実装方法、テストの書き方、リファクタリング（外から見た挙動が変わらないもの） | 決めて進める |
| **AI が提案し、人間が決める（設計）** | テーブル・カラムの設計、API のエンドポイント・リクエスト・レスポンスの形、アダプタなどのインターフェース設計、新しいパッケージの切り出し、TODO.md や architecture.md に書かれていない依存パッケージの追加、architecture.md の「未決事項」 | 下の「提案の手順」に従う。**承認されるまで、その設計に依存する実装はしない** |
| **人間に聞いて決める（挙動と安全）** | 承認済みの ADR にない、利用者から見える挙動やデータの扱い（データが消える・残る、何を拒否するかなど）、エラーの `code`、認証・権限や公開 API が返す範囲の変更、CI・検証スクリプトの変更、テストの削除 | 選択肢と推奨案を示して聞き、**答えが出るまでコミットしない** |
| **人間だけが決める（重要方針）** | プロダクトの方向性・対応範囲、ライセンス、architecture.md の「目的」「決定済み事項」や AGENTS.md の変更、有料の Cloudflare リソースの追加、本番環境への操作、シークレットの扱い | 自分からは変更しない。必要だと考えたら、TODO.md に `> BLOCKED: 人間の判断待ち: 〜` と書いて次へ進む |

迷ったら「人間が決める」側に倒す。

### 提案の手順

1. `/adr` スキル（Claude Code 以外では [docs/decisions/0000-template.md](docs/decisions/0000-template.md)）で、**ステータス「提案」** の ADR を書く。選択肢を 2 つ以上挙げ、推奨案とその理由を書く
2. TODO.md の該当タスクの直下に `> BLOCKED: 人間の判断待ち: docs/decisions/NNNN-xxx.md` と書く
3. ADR と TODO.md の変更だけを、ほかの変更と同じ手順でコミットしてマージし（`docs(adr): NNNN 〜 を提案`）、判断してほしい内容を人間に伝える。その後、その設計に依存しない次のタスクへ進む
4. **ADR のステータスを「承認」に変えるのは人間だけ**。AI は自分の提案を承認しない。architecture.md への反映も、承認後に人間（または人間の指示を受けた AI）が行う

人間は `pnpm decisions` で判断待ちの一覧を確認し、Claude Code では `/decide` で 1 件ずつ決められる。

### 人間が管理するファイル

次のファイルは、人間の明示的な指示がない限り AI が変更しない（Claude Code では編集時に確認を求める設定にしてある）。

- `AGENTS.md`、`CLAUDE.md`、`docs/architecture.md`
- `.claude/` 以下の設定・スキル・エージェント
- `docs/decisions/` の承認済み ADR

## 不変条件（`scripts/check-boundaries.sh` で一部を自動チェック）

- `packages/core`・`packages/db`・`packages/api-*`・`packages/admin-ui` は **Cloudflare 固有の API に直接触れない**（`D1Database`、`R2Bucket`、`env.DB`、`cloudflare:workers` など）。アダプタのインターフェース経由で使う
- Cloudflare 固有のコードは `packages/adapter-cloudflare` と `apps/*` にだけ置く
- **公開 API（api-public）は読み取り専用**。書き込み系のサービスを import しない
- 公開 API は `published`（と公開時刻を過ぎた `scheduled`）のコンテンツだけを返す
- DB は SQLite 方言のみ。トランザクションは D1 の `batch` 前提で書く（対話的トランザクションは使わない）
- コンテンツ本体は `contents` テーブルの JSON カラムに保存する（EAV 形式にしない）
- 入力はすべて Valibot で検証する（Zod は使わない）。権限チェックはサーバー側で行う
- Cloudflare Workflows は使わない
- 管理画面は SPA。Server Functions や Next.js は使わない

## コーディング規約

- TypeScript strict。`any` は使わない（やむを得ない場合は理由をコメントに書く）
- フォーマットは oxfmt、lint は oxlint（`pnpm check:write` で自動修正）。Claude Code では編集時にフックで自動修正・整形される
- バックエンドの層構造: domain（モデル・リポジトリのインターフェース）→ application（サービス）→ infrastructure（実装）→ presentation（Hono のルート）。内側の層は外側を import しない
- テストは対象ファイルの隣に `*.test.ts` で置く
- 管理画面の UI 文言は日本語を既定とし、i18n の仕組みを通して書く（コンポーネントに直接書かない。i18n の仕組みを入れるまでは日本語で直接書いてよい）。コード上の識別子・コミットの type は英語
- 日付・時刻は Temporal で扱う。`Date` は外部（DB・ライブラリ・外部 API など）との境界で変換するときだけ使う。日時は UTC で保存し、表示と入力のときに CMS のタイムゾーン設定に合わせて変換する。サーバー側のコードはネイティブの Temporal を使い、polyfill を import しない（[ADR 0005](docs/decisions/0005-temporal-polyfill.md)）
- コメントは「なぜ」を書く。「何をしているか」はコードで表す

## コミット規約

Conventional Commits を使う。本文は日本語でよい。

```
feat(core): コレクション定義の Valibot スキーマを追加

TODO: Phase 1 / スキーマ管理
```

- type: `feat` / `fix` / `refactor` / `test` / `docs` / `chore` / `build` / `ci`
- scope: パッケージ名（`core`, `db`, `api-admin`, `api-public`, `admin-ui`, `adapter-cloudflare` など）
- フッターに対応する TODO の Phase / セクションを書く
- `--no-verify` でフックを飛ばさない

## コマンド

| コマンド | 内容 |
|---|---|
| `pnpm next-task` | 次の未完了タスクを表示する |
| `pnpm decisions` | 人間の判断待ち（提案中の ADR と BLOCKED のタスク）を一覧する |
| `pnpm verify` | 完了の定義のチェックをまとめて実行する（`--fix` で先に自動修正） |
| `pnpm typecheck` | 全プロジェクトの型チェック |
| `pnpm check` / `pnpm check:write` | oxfmt と oxlint のチェック／自動修正 |
| `pnpm check:boundaries` | アーキテクチャの不変条件のチェック |
| `pnpm db:generate` | Drizzle のマイグレーション生成 |

pnpm が PATH にない環境では `mise exec -- pnpm <command>` を使う（`scripts/*.sh` は自動でこれを行う）。

## やってはいけないこと

- 本番環境への操作（`wrangler deploy`、`--remote` 付きの D1 操作、`wrangler secret`）。デプロイは人間が行う
- `git push --force`、`--no-verify`
- `.env*` やシークレットの読み書き・コミット
- テストを通すためにテストを消す・弱める
- TODO.md にないタスクを大きく進めること（必要なら先に TODO.md に追記する）
- ファイルを削除するときは `git rm` を使い、差分に残るようにする
