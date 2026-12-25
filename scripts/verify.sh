#!/usr/bin/env bash
# 完了の定義を満たしているかを 1 コマンドで確認する。AI エージェントはコミット前に必ず実行する。
#   bash scripts/verify.sh        # チェックのみ
#   bash scripts/verify.sh --fix  # 先に oxlint と oxfmt の自動修正をかける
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
  # oxlint の自動修正は整形を崩すことがある（import をまとめたときなど）ので、整形は後にかける
  step "oxlint --fix / oxfmt --write"
  pnpm_cmd exec oxlint --fix || true
  pnpm_cmd exec oxfmt --write || true
fi

run "format (oxfmt)" pnpm_cmd exec oxfmt --check
run "lint (oxlint)" pnpm_cmd exec oxlint --deny-warnings
run "typecheck" bash scripts/typecheck.sh
run "architecture boundaries" bash scripts/check-boundaries.sh
run "route tree (admin-ui)" pnpm_cmd --filter @kiji/admin-ui check:route-tree
run "unused code (knip)" pnpm_cmd exec knip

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
