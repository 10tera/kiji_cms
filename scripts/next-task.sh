#!/usr/bin/env bash
# TODO.md から次に着手すべき未完了タスクを表示する。
#   bash scripts/next-task.sh          # 次の 1 件（所属する Phase / セクション付き）
#   bash scripts/next-task.sh -n 5     # 次の 5 件
#   bash scripts/next-task.sh --summary # Phase ごとの進捗
# 「> BLOCKED:」の注記が直後にあるタスクは飛ばす。
# Phase 4（需要が見えてから）・「未決事項」・「保留」は人間の判断が要るので対象外。
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

count=1
mode=next
while [ $# -gt 0 ]; do
  case "$1" in
    -n) count="$2"; shift 2 ;;
    --summary) mode=summary; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

if [ "$mode" = summary ]; then
  awk '
    /^## / { phase=$0; sub(/^## /, "", phase); if (!(phase in seen)) { order[++n]=phase; seen[phase]=1 } next }
    /^[[:space:]]*- \[ \]/ { open[phase]++ }
    /^[[:space:]]*- \[x\]/ { done[phase]++ }
    END {
      for (i=1; i<=n; i++) {
        p=order[i]; t=open[p]+done[p]
        if (t>0) printf "%-40s %3d / %3d 完了\n", p, done[p]+0, t
      }
    }
  ' TODO.md
  exit 0
fi

awk -v want="$count" '
  /^## /  { phase=$0; sub(/^## /, "", phase); section=""; skip=(phase ~ /需要が見えてから|未決事項|保留/); next }
  skip { next }
  /^### / { section=$0; sub(/^### /, "", section); next }
  {
    if (pending != "") {
      if ($0 ~ /^[[:space:]]*> BLOCKED:/) { pending=""; next }
      print pending; found++; pending=""
      if (found >= want) exit
    }
  }
  /^[[:space:]]*- \[ \]/ {
    task=$0; sub(/^[[:space:]]*- \[ \] /, "", task)
    pending=sprintf("[%s / %s]\n  → %s (TODO.md:%d)", phase, (section!="" ? section : "-"), task, NR)
    next
  }
  END {
    if (pending != "" && found < want) { print pending; found++ }
    if (found == 0) print "未完了のタスクはありません"
  }
' TODO.md
