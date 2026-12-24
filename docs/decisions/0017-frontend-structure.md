# 0017: フロントエンド（管理画面）の構成

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-24
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-24、会話で決定）
- 関連: TODO.md「設計フェーズ」の「フロントエンドの構成」、Phase 1「管理画面の基盤」、[ADR 0002](0002-tooling-and-admin-ui-stack.md)、[ADR 0008](0008-admin-ui-build.md)、[ADR 0013](0013-backend-structure.md)、[ADR 0015](0015-admin-api.md)

## 背景

**決めてほしいこと:** 管理画面（`packages/admin-ui`）のディレクトリ構成と依存のルール、API の型の共有、データの取得とエラーの扱い、ファイルの命名、純粋な計算と副作用の分け方。

人間から、Functional Vertical Slice Architecture を紹介した記事を参考にしてほしいという指示があった。その原則は 3 つ。

- **Colocation**: 一緒に変わるものを近くに置く（機能ごとにまとめる）
- **Layering**: Application → Features → Domain / Data Access → Shared の向きにだけ依存する
- **FCIS（Functional Core / Imperative Shell）**: 純粋な計算（Core）と副作用（Shell）を分け、副作用は境界に閉じ込める

記事は Next.js を前提に書かれているが、記事自身が特定のレンダリング方式を前提としないと述べている。Next.js 固有の部分（`app/`、`"use server"`、RSC）を、kiji の Vite + TanStack Router の SPA（[ADR 0008](0008-admin-ui-build.md)）に読み替えて当てはめた。

この ADR も会話で論点ごとに決めた。人間はすべての論点で提案者の推奨を選んだ。

## 論点と決定

### 1. ディレクトリ構成と依存のルール

- **決定: 記事の 5 つの層に当てはめた次の構成にする**

```
packages/admin-ui/src/
├── app/                  Application 層: 起動、Provider、ルーター・QueryClient の組み立て
├── routes/               Application 層: TanStack Router のファイルルート。
│                           URL のパラメータを受けて features を組み合わせるだけの薄い層
├── features/             機能ごとの縦の切り口。features 同士は import しない
│   ├── collection-list/      コレクションの一覧・作成
│   ├── schema-editor/        フィールドの定義
│   ├── content-list/         コンテンツの一覧
│   ├── content-editor/       入稿（下書き・公開・スラッグ）
│   ├── media-library/        メディア一覧・アップロード
│   └── api-keys/             API キー
│       ├── ApiKeyList.tsx        View（Core）
│       ├── ApiKeyList.stories.tsx
│       ├── mask.ts               純粋な計算（Core）
│       ├── mask.test.ts
│       ├── messages.ts           この機能の UI 文言（論点「決めないこと」を参照）
│       └── index.ts              この機能の公開口
├── data/                 Data Access 層: 管理 API の呼び出しと TanStack Query の queryOptions
└── shared/
    ├── ui/               shadcn/ui などの汎用部品
    ├── lib/              純粋な汎用関数（日時の表示の変換、エラーの code から文言への変換など）
    └── infrastructure/   API クライアントの生成、Temporal の polyfill の読み込み
```

- **Domain 層は `@kiji/core` を使う**。[ADR 0013](0013-backend-structure.md) で `core/domain` をブラウザでも動かし管理画面と共有すると決めたので、コレクション・コンテンツの型、状態の判定、バリデータの組み立てはサーバーと同じものを使う。管理画面だけで使う型が出てきたら、そのときに `src/domain/` を足す
- 機能の中は最初から `ui/`・`model/` などに分けず、ファイルが増えて複雑になってから分ける（記事の助言）
- 依存のルール（記事の表に沿う）

| 依存 | 可否 |
|---|---|
| `app`・`routes` → `features` | 許可 |
| `features` → `features` | 禁止。複数の機能の組み合わせは `routes` で行う |
| `features` → `@kiji/core`・`data`・`shared` | 許可 |
| `data` → `@kiji/core`・`shared/infrastructure` | 許可 |
| `@kiji/core` → React・`data` | 禁止 |
| 管理画面 → `@kiji/core/admin`・`@kiji/core/public` | 禁止（[ADR 0013](0013-backend-structure.md)） |

### 2. 依存のルールをどう守らせるか

- **決定（提案者の推奨どおり）**
  - oxlint の `no-restricted-imports` を、ディレクトリごとの設定（overrides）で使う
  - ほかの層から機能を使うときは `features/xxx/index.ts` を通す。中のファイルを直接 import しない
  - oxlint で表しきれないものは `scripts/check-boundaries.sh` に足す

### 3. API の型の共有

- 選択肢: (A) Hono の RPC 機能（`hc`）で、`api-admin` の `AdminApp` の型だけを import する（提案者の推奨）／(B) OpenAPI を出力して型を生成する／(C) 型を手で書く
- **決定: A**。生成の手順が要らず、API を変えるとその場で型エラーになる。import するのは型だけ（`import type`）なので、管理画面のバンドルにサーバーのコードは入らない。ルートが増えて型チェックが重くなったら、ルートをまとまりごとに分けて対処する
- 公開 API の利用者向けの OpenAPI の出力（Phase 2「開発者体験」）とは分けて考える

### 4. データの取得とエラーの扱い

- **決定（提案者の推奨どおり）**
  - 管理 API を呼ぶ関数と TanStack Query の `queryOptions` は、`data/` にリソースごとに置く。コレクションの情報は複数の機能で使うので、機能の中ではなく `data/` で共有する
  - 書き込み（mutation）は、それを使う機能の中に置き、成功したら関係するキャッシュを無効にする
  - 401 は QueryClient の共通の処理で受けて、ページを読み込み直す（[ADR 0015](0015-admin-api.md)）
  - エラーの `code` から画面の文言への変換は `shared/lib` に 1 か所で持つ
  - フォームは TanStack Form と Valibot（[ADR 0002](0002-tooling-and-admin-ui-stack.md)）。入稿のフォームは `@kiji/core` のバリデータを使う

### 5. ファイルの命名

- **決定（提案者の推奨どおり）**
  - コンポーネントは PascalCase（`ContentEditor.tsx`）
  - それ以外は、リポジトリのほかのパッケージに合わせて kebab-case（`content-status.ts`、`use-content-draft.ts`）
  - ストーリーとテストは対象のすぐ隣に置く（`ContentEditor.stories.tsx`、`content-status.test.ts`）
  - import には `@/` のエイリアス（`@/features/content-editor`）を使う

### 6. FCIS の当てはめ方

- **決定（提案者の推奨どおり）**
  - 機能の中の計算（状態の表示、並べ替え、フォームの値から API に送る形への変換など）は、純粋な関数として書き、単体テストする
  - 現在時刻は関数の中で読まず、引数で受け取る（Temporal と組み合わせて日時の計算をテストしやすくする）
  - `useEffect` で状態を同期せず、計算で求められるものは計算で書く
  - テストの細かい分担（コンポーネントのテスト、Storybook、E2E）は「テストの方針」のテーマで決める

## このテーマで決めないこと

- UI 文言の i18n の仕組み（ライブラリ）は「多言語とタイムゾーン」のテーマで、コンテンツの多言語と一緒に決める。それまでは文言を機能ごとの `messages.ts` に日本語で集め、ライブラリを入れるときの置き換えを機械的に済ませる

## 影響

- docs/architecture.md の「構成の全体像」に、管理画面の構成の要点を足す
- TODO.md の Phase 1「管理画面の基盤」に、ディレクトリの組み替え、`@/` のエイリアス、依存のルールの lint、`hc` のクライアント、QueryClient の 401 の扱い、エラーの文言の変換を足す。`hc` を使うために、`admin-ui` の依存に `hono` を足す
