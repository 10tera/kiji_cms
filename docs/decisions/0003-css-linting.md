# 0003: Biome を外したあとの CSS の lint

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-22
- 提案者: AI エージェント（Claude）
- 決定者: 10tera（2026-12-22、`/decide` で決定）
- 関連: TODO.md「Phase 0 / 開発ツール: Biome から oxc 系への移行」、[ADR 0002](0002-tooling-and-admin-ui-stack.md)、[docs/tooling/biome-to-oxlint.md](../tooling/biome-to-oxlint.md)

## 背景

**決めてほしいこと:** Biome を外すと CSS の lint（Biome の recommended のうち CSS 用の 24 ルール）がなくなる。その代わりを用意するかどうか。

- oxlint は JavaScript / TypeScript だけを検査し、CSS は検査しない
- 管理画面は Tailwind CSS v4 + shadcn/ui で作る（ADR 0002）。手書きの CSS は、Tailwind の設定（`@import "tailwindcss"`、`@theme`、`@custom-variant` など）と、少しのグローバルなスタイルに限られる見込み
- 今リポジトリにある CSS（`frontend/` 以下の 3 ファイル、約 220 行）は、Next.js と一緒に削除する予定
- CSS の整形は oxfmt で行う予定（別タスク）。ここで決めるのは lint（誤りの検出）だけ

## 選択肢

### A: CSS の lint はしない

- 長所: 依存が増えない。設定の維持も要らない。Tailwind では CSS を手で書く量が少ないので、検出したい誤りもほとんど出ない
- 短所: 手書きの CSS の誤り（存在しないプロパティ、重複した宣言、詳細度の逆転など）を機械では検出できない。管理画面の見た目が崩れれば E2E（Playwright）やレビューで気づく前提になる

### B: Stylelint を導入する（`stylelint-config-standard` + Tailwind v4 用の設定）

- 長所: CSS の lint として一番使われていて、Biome の CSS ルールの大半に相当するルールがある
- 短所: 依存が増える（Stylelint と設定パッケージ）。Tailwind v4 の独自の記法（`@theme`、`@apply`、`@custom-variant`、`theme()` など）を誤検知しないよう、設定を調整し続ける必要がある。oxc 系に揃えて道具を減らすという ADR 0002 の方向とは逆になる

### C: CSS の lint のためだけに Biome を残す（`biome lint` の対象を `*.css` に絞る）

- 長所: 今の CSS ルールをそのまま使える。新しい道具を覚えなくてよい
- 短所: Biome を外すという ADR 0002 の決定を一部覆すことになる。Biome も Tailwind v4 の at-rule を「不明な at-rule」（`noUnknownAtRules`）として検出するので、結局は設定の調整が要る

## 推奨案（提案者の意見）

**A（CSS の lint はしない）を推奨する。**

- Tailwind + shadcn/ui の構成では、手書きの CSS はほぼ Tailwind の設定だけになり、lint で防げる誤りがほとんど残らない
- B と C は、どちらも Tailwind v4 の記法に合わせた調整が必要で、その手間に見合う効果が今は見込めない
- 依存と道具を減らすという ADR 0002 の方向にも合う

弱点: 手書きの CSS が増えた場合（独自のコンポーネントのスタイル、印刷用のスタイルなど）は、誤りを検出できない。その場合に備えて、「`*.css` の行数が一定（目安 300 行）を超えたら、この ADR を見直す」ことを TODO.md に書いておくことを提案する。

## 決定（人間が記入）

**A（CSS の lint はしない）を採用する。** 推奨案どおり。

- Biome を外した時点で CSS の lint はなくなるが、代わりの道具は入れない
- 見直しの条件として、「`*.css` の合計が 300 行を超えたら、この ADR を見直す」を TODO.md に書く

## 影響

- A の場合: 追加の作業はない。Biome を外す時点で CSS の lint はなくなる。見直しの条件を TODO.md に追記する
- B の場合: TODO.md の oxc 移行の節に「Stylelint の導入と Tailwind v4 向けの設定」を追加する。`scripts/verify.sh`・フック・CI にも組み込む
- C の場合: 「Biome を削除する」タスクを「Biome の対象を CSS に絞る」に書き換え、ADR 0002 の該当箇所を置き換える ADR が必要になる
