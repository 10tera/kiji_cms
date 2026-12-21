#!/usr/bin/env bash
# tsconfig.json を持つ各プロジェクトを型チェックする。
# ルートの tsconfig.json は files: [] + references なので、`tsc --noEmit` だけでは何もチェックされない。
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

projects=()
for dir in backend frontend packages/* apps/*; do
  [ -f "$dir/tsconfig.json" ] && projects+=("$dir")
done

if [ ${#projects[@]} -eq 0 ]; then
  echo "型チェック対象の tsconfig.json がありません"
  exit 0
fi

failed=0
for p in "${projects[@]}"; do
  if pnpm_cmd exec tsc -p "$p" --noEmit; then
    ok "typecheck: $p"
  else
    ng "typecheck: $p"
    failed=1
  fi
done
exit $failed
