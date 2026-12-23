#!/usr/bin/env bash
# tsconfig.json を持つ各プロジェクトを型チェックする。
# ルートの tsconfig.json は files: [] + references なので、`tsc --noEmit` だけでは何もチェックされない。
#
# 既定では TypeScript ネイティブ版の tsgo（@typescript/native-preview）を使う（ADR 0002）。
# tsgo はまだプレビュー版なので、問題があれば従来の tsc に戻せるようにしてある:
#   bash scripts/typecheck.sh --tsc   または   TYPECHECK_TSC=1 bash scripts/typecheck.sh
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

checker="tsgo"
# 打ち間違いのまま気づかずに tsgo で動くのを避けるため、想定外の引数や値はエラーにする
case "${1:-}" in
  --tsc) checker="tsc" ;;
  "") ;;
  *) echo "usage: $0 [--tsc]" >&2; exit 2 ;;
esac
case "${TYPECHECK_TSC:-}" in
  1) checker="tsc" ;;
  "" | 0) ;;
  *) echo "TYPECHECK_TSC には 1 か 0 を指定してください" >&2; exit 2 ;;
esac

projects=()
# tsconfig.node.json は、Node で動く設定ファイル（vite.config.ts など）を、ランタイムの型が違う src とは別に確かめるためのもの
for dir in backend frontend packages/* apps/*; do
  [ -f "$dir/tsconfig.json" ] && projects+=("$dir")
  [ -f "$dir/tsconfig.node.json" ] && projects+=("$dir/tsconfig.node.json")
done

if [ ${#projects[@]} -eq 0 ]; then
  echo "型チェック対象の tsconfig.json がありません"
  exit 0
fi

failed=0
for p in "${projects[@]}"; do
  if pnpm_cmd exec "$checker" -p "$p" --noEmit; then
    ok "typecheck ($checker): $p"
  else
    ng "typecheck ($checker): $p"
    failed=1
  fi
done
exit $failed
