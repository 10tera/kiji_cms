#!/usr/bin/env bash
# 完了の定義を満たしているかを 1 コマンドで確認する。AI エージェントはコミット前に必ず実行する。
#   bash scripts/verify.sh        # チェックのみ
#   bash scripts/verify.sh --fix  # 先に Biome の自動修正をかける
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

results=()
failed=0

run() {
  local name="$1"
  shift
  step "$name"
  if "$@"; then
    results+=("✔ $name")
  else
    results+=("✘ $name")
    failed=1
  fi
}

has_script() {
  jq -e --arg s "$1" '.scripts[$s] // empty' package.json >/dev/null
}

if [ "${1:-}" = "--fix" ]; then
  step "biome check --write"
  pnpm_cmd exec biome check --write || true
fi

run "lint / format (biome)" pnpm_cmd exec biome check --error-on-warnings
run "typecheck" bash scripts/typecheck.sh
run "architecture boundaries" bash scripts/check-boundaries.sh

if has_script test; then
  run "test" pnpm_cmd test
else
  step "test"
  echo "package.json に test スクリプトがありません（スキップ）"
  results+=("- test (未設定)")
fi

printf '\n===== verify 結果 =====\n'
printf '%s\n' "${results[@]}"

if [ $failed -ne 0 ]; then
  ng "verify 失敗。上のエラーを直してから再実行してください"
  exit 1
fi
ok "verify 成功"
