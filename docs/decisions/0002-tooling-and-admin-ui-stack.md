# 0002: 開発ツールと管理画面の技術スタック、Workflows を使わない方針

- ステータス: 承認
- 日付: 2026-12-21
- 提案者: AI エージェント（Claude）
- 決定者: 人間（プロジェクトオーナー）
- 関連: TODO.md「Phase 0 / 開発ツール」「Phase 1 / 管理画面の基盤」「Phase 2 / Webhook の信頼性」「保留」「最後に」

## 背景

**決めてほしいこと:** 新しく作り直す段階で採用する開発ツールと管理画面のライブラリ、非同期処理に Cloudflare Workflows を使うかどうか。

AI エージェントが自律的に開発する前提なので、検証が速いこと、AI が書くコードの事故を道具で防げること、AI が扱い慣れていることを重視する。

## 選択肢と決定

AI が提案した候補を、人間が項目ごとに採否を決めた。

| 項目 | 決定 |
|---|---|
| Biome → oxlint + oxfmt | 採用 |
| Knip（未使用のコード・依存の検出） | 採用 |
| pnpm catalogs | 採用 |
| Node 24 LTS | 採用 |
| TypeScript ネイティブ版（tsgo）での型チェック | 採用（問題があれば tsc に戻せるようにする） |
| tsconfig の厳格化（`verbatimModuleSyntax`・`erasableSyntaxOnly`・`noUncheckedIndexedAccess`） | 採用 |
| Tailwind CSS v4 + shadcn/ui | 採用 |
| React Compiler | 採用 |
| TanStack Form | 採用 |
| Playwright（E2E） | 採用 |
| `hono-openapi`（OpenAPI 出力） | 採用（[0001](0001-valibot.md) で Valibot にしたため、`@hono/zod-openapi` ではなくこちら） |
| Renovate | 採用。ただし着手は最後 |
| Cloudflare Workflows | **不採用**。Workflows なしで実現できるものは実現し、難しいものは保留にする |
| Changesets | 今回は判断しない（npm で配布する段階で改めて検討する） |
| Turborepo / Nx | 不採用（パッケージ数が少ないうちは pnpm workspace で足りる） |

## 推奨案（提案者の意見）

Phase 0 に Knip・pnpm catalogs・Node 24・tsconfig の厳格化を入れることを推奨した。

## 決定（人間が記入）

上の表のとおり。

## 影響

- **Workflows を使わない**ため、Webhook の再送は D1 の送信履歴テーブルと Cron Triggers で実現する（Node 版ではタイマーで同じ処理を呼べるので、移植性も保てる）
- Worker 1 回の実行の制限を超える長時間の処理（大量インポート、一括変換、全データのエクスポートなど）は TODO.md の「保留」に積み、着手前に実現方法を ADR で提案する
- 開発ツールの移行（oxc・tsgo・Knip）に合わせて、`scripts/verify.sh`・フック・CI・AGENTS.md を更新する必要がある
