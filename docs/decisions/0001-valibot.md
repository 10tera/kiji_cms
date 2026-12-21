# 0001: バリデーションライブラリに Valibot を使う

- ステータス: 承認
- 日付: 2026-12-21
- 提案者: 人間
- 決定者: 人間（プロジェクトオーナー）
- 関連: TODO.md「Phase 0 / バリデーション: Zod から Valibot へ」

## 背景

**決めてほしいこと:** 入力検証・スキーマ定義に使うライブラリを Zod と Valibot のどちらにするか。

kiji ではバリデーションを API（管理・公開）、管理画面のフォーム、コレクション定義から動的に組み立てる検証の 3 か所で使う。管理画面の SPA と Worker の両方にバンドルされる。

## 選択肢

### A: Zod 4

- 長所: 利用者・情報が多い。`@hono/zod-openapi` など Hono 周辺の対応が厚い
- 短所: バンドルサイズが大きい（軽量版の `zod/mini` はあるが API が別になる）

### B: Valibot

- 長所: 関数を組み合わせる設計で、使った分だけバンドルされる（Worker のサイズ上限と管理画面の読み込みに有利）。Standard Schema に対応しており、`@hono/standard-validator`・`hono-openapi`・TanStack Form から使える
- 短所: Zod より情報が少ない。AI が Zod の書き方と混同しないよう注意が要る

## 推奨案（提案者の意見）

B（Valibot）。

## 決定（人間が記入）

B: Valibot を使う。Hono との接続は `@hono/standard-validator`、OpenAPI の出力は `hono-openapi` を使う。

## 影響

- `zod`・`@hono/zod-validator` を外し、`valibot`・`@hono/standard-validator` に置き換えた
- AGENTS.md の不変条件、docs/architecture.md の技術スタックを Valibot に更新した
- ライブラリに依存させたくない層（`packages/core` のドメインモデルなど）でも、検証スキーマは Valibot で書いてよい（Valibot はランタイムに依存しない）
