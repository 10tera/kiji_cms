#!/usr/bin/env bash
# 人間の判断待ちを一覧する。
# - docs/decisions/ のうち、ステータスが「提案」の ADR
# - TODO.md で `> BLOCKED: 人間の判断待ち` が付いたタスク
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

echo "== 提案中の ADR =="
found=0
for f in docs/decisions/[0-9][0-9][0-9][0-9]-*.md; do
  [ -e "$f" ] || continue
  case "$f" in *0000-template.md) continue ;; esac
  if grep -qE '^- ステータス:[[:space:]]*提案' "$f"; then
    title=$(head -1 "$f" | sed 's/^# //')
    echo "  $f  ($title)"
    found=1
  fi
done
[ $found -eq 0 ] && echo "  なし"

echo
echo "== 人間の判断待ちのタスク（TODO.md） =="
awk '
  /^## /  { phase=$0; sub(/^## /, "", phase) }
  /^[[:space:]]*- \[ \]/ { task=$0; sub(/^[[:space:]]*- \[ \] /, "", task); line=NR; next }
  /^[[:space:]]*> BLOCKED:/ {
    note=$0; sub(/^[[:space:]]*> BLOCKED:[[:space:]]*/, "", note)
    printf "  [%s] %s (TODO.md:%d)\n    %s\n", phase, task, line, note
    n++
  }
  END { if (n == 0) print "  なし" }
' TODO.md
