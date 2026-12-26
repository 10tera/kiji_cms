#!/usr/bin/env bash
# main への直接の push を止める（Lefthook の pre-push から呼ぶ）。main は PR のマージでだけ進める。
# 権限設定のコマンドのパターンでは、引数なしの `git push` などを塞ぎきれないので、送り先の ref で判定する。
# 標準入力は Git の pre-push フックの形式（<ローカル ref> <sha> <リモート ref> <sha>）
set -uo pipefail

while read -r _ _ remote_ref _; do
  if [ "$remote_ref" = refs/heads/main ]; then
    echo "main へは直接 push できません。ブランチを切って PR を作ってください" >&2
    exit 1
  fi
done
