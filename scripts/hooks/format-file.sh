#!/usr/bin/env bash
# Claude Code の PostToolUse フック: 編集されたファイルを oxlint で自動修正し、oxfmt で整形する。
# stdin にフックの JSON を受け取る。整形できないファイルは何もしない。
source "$(dirname "$0")/../lib.sh"

f=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty')
[ -n "$f" ] && [ -f "$f" ] || exit 0

cd "$REPO_ROOT"

case "$f" in
  *.ts | *.tsx | *.js | *.jsx | *.mjs | *.cjs)
    # 直せない違反が残っていても整形は続ける（違反は verify で検出する）。整形を崩す修正があるので、整形は後にかける
    pnpm_cmd exec oxlint --fix "$f" >/dev/null || true
    ;;
  *.json | *.jsonc | *.css) ;;
  *) exit 0 ;;
esac

# .oxfmtrc.json の ignorePatterns に当たるファイル（.claude/ など）は oxfmt が飛ばす
pnpm_cmd exec oxfmt --write --no-error-on-unmatched-pattern "$f" >/dev/null
