#!/usr/bin/env bash
# 共通関数。各スクリプトから `source "$(dirname "$0")/lib.sh"` で読み込む。

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# pnpm が PATH にない環境（mise を activate していないシェル、AI エージェントの実行環境など）でも動くようにする
pnpm_cmd() {
  if command -v pnpm >/dev/null 2>&1; then
    pnpm "$@"
  elif [ -x "$HOME/.local/bin/mise" ]; then
    "$HOME/.local/bin/mise" exec -- pnpm "$@"
  elif command -v mise >/dev/null 2>&1; then
    command mise exec -- pnpm "$@"
  else
    echo "pnpm が見つかりません。mise install を実行してください" >&2
    return 127
  fi
}

step() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
ok() { printf '\033[1;32m✔ %s\033[0m\n' "$*"; }
ng() { printf '\033[1;31m✘ %s\033[0m\n' "$*"; }
