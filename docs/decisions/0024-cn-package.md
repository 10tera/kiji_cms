# 0024: クラス名をまとめる関数（`cn` パッケージか、`clsx` と `tailwind-merge` か）

- ステータス: 承認
  <!-- 提案 / 承認 / 却下 / 置き換え済み（NNNN）。「提案」以外に変えるのは人間のみ -->
- 日付: 2026-12-25
- 提案者: Claude Code（Opus 5.5）
- 決定者: 10tera（2026-12-25、会話で決定）
- 関連: TODO.md Phase 1「管理画面の基盤」の shadcn/ui の初期設定のタスク、[ADR 0022](0022-shadcn-ui-setup.md)、[ADR 0023](0023-shadcn-ui-style-and-font.md)

## 背景

**決めてほしいこと:** shadcn/ui のコンポーネントがクラス名をまとめるのに使う関数（`cn()`）を、新しい `cn` パッケージにするか、ADR 0022 のとおり `clsx` と `tailwind-merge` で自分で書くか。

[ADR 0022](0022-shadcn-ui-setup.md) では、shadcn/ui の初期設定が入れるものとして、`clsx` と `tailwind-merge`（2 つを組み合わせて `cn()` を作る）を依存に足すと決めた。ところが、初期設定を作業用のコピーで試したところ、今の shadcn/ui の CLI（4.24.1）は、この 2 つの代わりに `cn` パッケージ（0.5.2）を入れた。

- `cn` は shadcn/ui の作者たちが作っているパッケージで、`clsx` と `tailwind-merge` の代わりになる。使い方（API）は同じで、依存はない。速さを売りにしている
- CLI で足すコンポーネントは `import { cn } from "cn"` と、パッケージから直接 import する形で書かれている。初期設定が作る `lib/utils.ts` も `export { cn } from "cn"` だけになっている
- CLI には、`clsx` と `tailwind-merge` から `cn` へ書き換えるコマンド（`shadcn migrate cn`）もある

`cn` は ADR 0022 で決めた依存に入っていないので、AGENTS.md の判断のルールに従って提案する。

## 選択肢

### A: `cn` パッケージを使う（今の shadcn/ui の既定）

- 長所: CLI で足したコンポーネントを、そのまま使える。依存は `clsx` と `tailwind-merge` の 2 つが `cn` の 1 つに減る。shadcn/ui がこれから合わせていく側
- 短所: まだ 0.x の新しいパッケージで、`tailwind-merge` ほど長く使われていない。Tailwind のクラスの解釈に不具合があると、見た目が黙って崩れる

### B: `clsx` と `tailwind-merge` で `cn()` を自分で書く（ADR 0022 のとおり）

`shared/lib` に `cn()` を書き、CLI で足したコンポーネントの `from "cn"` を、そのつど `@/shared/lib/utils` に書き換える。

- 長所: 長く使われていて、情報の多いパッケージを使える
- 短所: コンポーネントを足すたびに、import を手で直す。直し忘れると、`cn` が依存にないので型チェックとビルドで落ちる（黙って壊れることはない）。shadcn/ui の既定から外れる

## 推奨案（提案者の意見）

**A（`cn` パッケージ）**。ADR 0022・0023 では、shadcn/ui の既定に合わせて手で直す量を減らす方針を選んでいる。B では、コンポーネントを足すたびに直すことになり、その方針と合わない。使い方は `clsx` と `tailwind-merge` と同じなので、問題が出たら B に戻すのも、`cn()` の中身と import を書き換えるだけで済む。

推奨案の弱点:

- `cn` はまだ 0.x で、使われている実績が少ない。不具合があると、クラスの上書きが効かずに見た目が崩れる。コンポーネントのストーリーで見た目を確かめる
- 0.x のうちは、マイナーバージョンでも互換性のない変更が入りうる。上げるときは、変更点を読んでからにする

## 決定（人間が記入）

提案者の推奨案 A（`cn` パッケージを使う）を選んだ。ADR 0022 で依存に足すとした `clsx` と `tailwind-merge` は足さず、代わりに `cn` を足す。

## 影響

- A なら、ADR 0022 で依存に足すとした `clsx` と `tailwind-merge` の代わりに、`cn` を catalog と `packages/admin-ui` の dependencies に足す（ADR 0022 の本文は変えず、この ADR で置き換える）。`shared/lib/utils.ts` は `export { cn } from "cn"` だけにする（CLI の既定どおり）
- B なら、`clsx` と `tailwind-merge` を足し、`shared/lib/utils.ts` に `cn()` を書く。CLI で足したコンポーネントの import を書き換える手順を TODO.md に書く
- どちらでも、docs/architecture.md の技術スタックの表の「管理画面の UI」に書き足す
