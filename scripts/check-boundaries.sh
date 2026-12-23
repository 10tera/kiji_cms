#!/usr/bin/env bash
# アーキテクチャの不変条件を機械的にチェックする（docs/architecture.md「移植性」）。
# - Cloudflare 非依存であるべきパッケージが Cloudflare 固有の API に触れていないか
# - 公開 API が書き込み系の処理を import していないか
set -uo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

failed=0

# Cloudflare に依存してはいけないパッケージ
portable_dirs=()
for d in packages/core packages/db packages/api-admin packages/api-public packages/admin-ui; do
  [ -d "$d" ] && portable_dirs+=("$d")
done

# Cloudflare 固有の API・型・パッケージ
cf_pattern='cloudflare:workers|D1Database|R2Bucket|KVNamespace|DurableObject|getCloudflareContext|@opennextjs/cloudflare|drizzle-orm/d1|env\.(DB|BUCKET|MEDIA|KV|QUEUE)\b|ExecutionContext'

if [ ${#portable_dirs[@]} -gt 0 ]; then
  if hits=$(grep -rnE "$cf_pattern" "${portable_dirs[@]}" \
      --include='*.ts' --include='*.tsx' \
      --exclude-dir=node_modules --exclude='*.test.ts' --exclude='*.d.ts' 2>/dev/null); then
    ng "Cloudflare 非依存のパッケージで Cloudflare 固有 API を使っています（アダプタ経由にしてください）"
    echo "$hits"
    failed=1
  else
    ok "移植性: ${portable_dirs[*]} は Cloudflare に直接依存していません"
  fi
else
  ok "移植性: 対象パッケージがまだありません（スキップ）"
fi

# 公開 API から書き込み系サービスを import していないか
if [ -d packages/api-public ]; then
  write_pattern='(create|update|delete|upsert|remove)[A-Z][A-Za-z]*Service|from ["'\''][^"'\'']*api-admin'
  if hits=$(grep -rnE "$write_pattern" packages/api-public \
      --include='*.ts' --exclude-dir=node_modules --exclude='*.test.ts' 2>/dev/null); then
    ng "公開 API が書き込み系の処理を参照しています（公開 API は読み取り専用）"
    echo "$hits"
    failed=1
  else
    ok "公開 API は読み取り専用です"
  fi
fi

# 採用しないと決めたライブラリ・機能（ADR 0001 / 0002）
src_dirs=()
for d in packages apps backend frontend db; do
  [ -d "$d" ] && src_dirs+=("$d")
done
if [ ${#src_dirs[@]} -gt 0 ]; then
  banned='from ["'\''](zod|zod/[^"'\'']*|@hono/zod-[^"'\'']*)["'\'']|WorkflowEntrypoint|cloudflare:workflows'
  if hits=$(grep -rnE "$banned" "${src_dirs[@]}" \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules 2>/dev/null); then
    ng "採用しないと決めたライブラリ・機能を使っています（Zod → Valibot: ADR 0001、Workflows 不使用: ADR 0002）"
    echo "$hits"
    failed=1
  else
    ok "Zod・Cloudflare Workflows は使われていません"
  fi
fi

# 対話的トランザクションを使っていないか（D1 が対応していないため。複数の書き込みは batch でまとめる。ADR 0007）
# 型の上では Drizzle の db.transaction() を呼べてしまうので、ここで検出する
tx_dirs=()
for d in packages apps; do
  [ -d "$d" ] && tx_dirs+=("$d")
done
if [ ${#tx_dirs[@]} -gt 0 ]; then
  # コメントの行（`//` や JSDoc の `*` で始まる行）は除く
  if hits=$(grep -rnE '\.transaction\(' "${tx_dirs[@]}" \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules 2>/dev/null \
      | grep -vE '^[^:]+:[0-9]+:[[:space:]]*(//|\*|/\*)'); then
    ng "対話的トランザクション（transaction()）を使っています。複数の書き込みは batch でまとめてください（ADR 0007）"
    echo "$hits"
    failed=1
  else
    ok "対話的トランザクションは使われていません"
  fi
fi

exit $failed
