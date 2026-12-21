#!/usr/bin/env bash
# Claude Code の PostToolUse フック: 編集されたファイルを Biome で整形する。
# stdin にフックの JSON を受け取る。整形できないファイルは何もしない。
source "$(dirname "$0")/../lib.sh"

f=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty')
[ -n "$f" ] && [ -f "$f" ] || exit 0

case "$f" in
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.cjs | *.json | *.jsonc | *.css) ;;
  *) exit 0 ;;
esac

cd "$REPO_ROOT"
pnpm_cmd exec biome check --write --no-errors-on-unmatched --files-ignore-unknown=true "$f"
