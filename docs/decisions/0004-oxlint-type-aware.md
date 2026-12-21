# 0004: oxlint の型情報を使うルール（type-aware linting）のために oxlint-tsgolint を追加する

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-22
- 提案者: AI エージェント（Claude）
- 決定者: 10tera（2026-12-22、`/decide` で決定）
- 関連: TODO.md「Phase 0 / 開発ツール: Biome から oxc 系への移行」、[ADR 0002](0002-tooling-and-admin-ui-stack.md)、[docs/tooling/biome-to-oxlint.md](../tooling/biome-to-oxlint.md) の「保留」

## 背景

**決めてほしいこと:** oxlint の型情報を使うルールを有効にするために、依存パッケージ `oxlint-tsgolint` を追加するかどうか。追加する場合、型情報を使うルールのうちどこまでを有効にするか。

- oxlint の `--type-aware` は、別パッケージの `oxlint-tsgolint` がないと動かない（`Failed to find type-aware linter executable. You may need to add the tsrs or oxlint-tsgolint package` と表示される）。このパッケージは TODO.md にも architecture.md にも書かれていないので、追加するには人間の判断が要る
- `oxlint-tsgolint` は TypeScript のネイティブ版（tsgo、ADR 0002 で採用済み）を使って型情報を得る、oxc プロジェクト公式の補助パッケージ。プラットフォーム別のバイナリを optionalDependencies で入れる（darwin-arm64 で約 21MB）
- Biome の recommended から移せずに保留にした 3 ルール（`useOptionalChain` / `useExportType` / `useLiteralKeys`）は、これがないと移せない

### リポジトリには入れずに試した結果（oxlint 1.98.0 + oxlint-tsgolint 7.1.2000）

- 保留の 3 ルール（`typescript/prefer-optional-chain`・`typescript/consistent-type-exports`・`typescript/dot-notation`）は、違反を入れた検査用のファイルでそれぞれ検出できた
- `--type-aware` を付けると、oxlint が既定で有効にしている型情報を使うルール（correctness・suspicious に含まれるもの）も動く。今のコードでは `typescript/no-unsafe-class-instance-assignment` が 1 件出る（`frontend/src/app/api/[[...route]]/route.ts`。Next.js と一緒に削除する予定のファイル）
- 実行時間: リポジトリ全体で約 0.55 秒（`--type-aware` なしは約 0.40 秒）

## 選択肢

### A: oxlint-tsgolint を追加し、`--type-aware` を常に付ける。既定で有効になるルールと保留の 3 ルールを使う

- 長所: Biome の recommended の移行が完全に終わる。型情報を使う correctness のルール（Promise の扱い忘れなどの誤り）も検出できるようになる。実行時間の増加は小さい。tsgo を使うので ADR 0002 の方向と合う
- 短所: 依存が 1 つ（とプラットフォーム別のバイナリ）増える。oxlint の type-aware はまだ新しい機能で、oxlint と oxlint-tsgolint のバージョンを揃えて上げる必要がある。tsconfig が正しく書かれていないと検査できないファイルが出る

### B: oxlint-tsgolint を追加するが、保留の 3 ルールだけを有効にする（既定で有効になる型情報のルールは無効にする）

- 長所: Biome から移すことだけに範囲を絞れる。新しく出る指摘が少ない
- 短所: 型情報を使う correctness のルールを、設定でわざわざ止めることになる。どのルールが型情報を使うかを把握して設定し続ける必要がある

### C: 追加しない（type-aware linting は使わない）

- 長所: 依存が増えない
- 短所: 保留の 3 ルールは Biome を外した時点で検査されなくなる。`useOptionalChain` などは書き方の好みに近いが、`consistent-type-exports` は `verbatimModuleSyntax` を使うと TypeScript が代わりに検出するので、その設定も合わせて考える必要がある

## 推奨案（提案者の意見）

**A を推奨する。**

- Biome を外すときに検査が弱くならない。保留の 3 ルールに加えて、型情報がないと見つけられない誤り（`no-floating-promises` など、Workers の非同期処理で特に起きやすいもの）を検出できるのは、AI が実装を担う体制で効果が大きい
- 実行時間の増加は約 0.15 秒で、`pnpm verify`・フック・CI の速さはほとんど変わらない
- tsgo と同じ TypeScript のネイティブ版を使うので、ADR 0002 の方向とも合う

弱点: oxlint の type-aware はまだ新しく、oxlint と oxlint-tsgolint のバージョンの組み合わせによって動かなくなることがある。そのため、両方を pnpm catalogs で同時に上げる運用にする。既定で有効になるルールが今後増えると、oxlint を上げたときに新しい指摘が出ることがある。

## 決定（人間が記入）

**A を採用する。** 推奨案どおり。

- `oxlint-tsgolint` を devDependencies に追加し、oxlint は常に `--type-aware` を付けて実行する
- oxlint が既定で有効にする型情報のルールと、保留にしていた 3 ルール（`typescript/prefer-optional-chain`・`typescript/consistent-type-exports`・`typescript/dot-notation`）の両方を使う
- oxlint と oxlint-tsgolint は同時に上げる

## 影響

- A の場合: `oxlint-tsgolint` を devDependencies に追加し、`lint:oxlint` などの scripts に `--type-aware` を付ける。`.oxlintrc.json` に保留の 3 ルールを追加し、docs/tooling/biome-to-oxlint.md の「保留」を解消する。`frontend/` の 1 件は、削除までの間 `.oxlintrc.json` の ignorePatterns で除くか、ルールを抑制するコメントで扱う
- B の場合: A に加えて、既定で有効になる型情報のルールを `.oxlintrc.json` で個別に off にする
- C の場合: TODO.md の該当タスクを「行わない」として閉じ、docs/tooling/biome-to-oxlint.md の「保留」を「採用しない」に移す。`consistent-type-exports` の代わりに tsconfig の `verbatimModuleSyntax` を検討するタスクを足す
