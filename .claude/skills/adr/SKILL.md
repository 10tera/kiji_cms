---
name: adr
description: 設計判断が必要になったときに、ステータス「提案」の ADR を docs/decisions/ に書き、人間の判断を待つ状態にする。テーブル・API・インターフェースの設計、TODO にない依存パッケージの追加、architecture.md の未決事項に当たったときに使う。AI は提案までで、承認はしない。
---

# adr: 設計判断の提案

引数 `$ARGUMENTS` は判断の題名（例: `/adr リッチテキストの保存形式`）。

**AI は ADR を「提案」として書くだけで、承認しない。** ステータスを「承認」に変える、architecture.md の決定済み事項に反映する、といった操作は人間（`/decide`）が行う。

## 手順

1. `docs/decisions/` の既存ファイルを見て、次の連番（4 桁）を決める。同じ題材の ADR がすでにあれば、それを読んで、本当に新しい判断が必要かを確かめる
2. `docs/decisions/0000-template.md` をもとに `docs/decisions/NNNN-<英語の短い slug>.md` を作る。ステータスは **「提案」** にする
3. 選択肢は最低 2 つ挙げ、それぞれの長所・短所を書く。推奨案とその理由を、kiji の方針（Cloudflare ファースト、移植性、スケール、無料枠での運用、日本語を第一にした多言語対応）に照らして書く。推奨案の弱点も隠さず書く
4. 人間が判断しやすいように、冒頭の「背景」に「何を決めてほしいのか」を 1〜2 文で書く
5. TODO.md の該当タスクの直下に `> BLOCKED: 人間の判断待ち: docs/decisions/NNNN-xxx.md` を書く
6. `origin/main` から切ったブランチで ADR と TODO.md の変更だけをコミットし（`docs(adr): NNNN <題名> を提案`）、push して PR を作り、`bash scripts/merge-pr.sh <PR 番号>` でマージする
7. ADR の要点（決めてほしいこと、選択肢、推奨案）を報告する。その後、指示があれば、その設計に依存しない次のタスクへ進む（`bash scripts/next-task.sh` は BLOCKED のタスクを飛ばす）
