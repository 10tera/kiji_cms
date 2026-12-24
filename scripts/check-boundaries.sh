#!/usr/bin/env bash
# アーキテクチャの不変条件を機械的にチェックする（docs/architecture.md「移植性」）。
# - Cloudflare 非依存であるべきパッケージが Cloudflare 固有の API に触れていないか
# - 公開 API が書き込み系の処理を import していないか
# - テスト用の DB をテスト以外から import していないか
# - core が Drizzle と @kiji/db に依存していないか
# - public-worker・公開 API が管理用のリポジトリの束（書き込みのメソッドを持つ）を作っていないか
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

# core は Drizzle と @kiji/db に依存しない（ADR 0013）。DB にはリポジトリのインターフェースを通してだけ触れ、
# Drizzle による実装は packages/db に置く。依存の向きは db → core で、逆にすると循環する
if [ -d packages/core ]; then
  if hits=$(grep -rnE 'from ["'\''](drizzle-orm|drizzle-orm/[^"'\'']*|@kiji/db|@kiji/db/[^"'\'']*)["'\'']' packages/core \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules 2>/dev/null); then
    ng "core が Drizzle か @kiji/db を import しています（リポジトリのインターフェースを core に置き、実装は packages/db に置く）"
    echo "$hits"
    failed=1
  elif hits=$(grep -nE '"(drizzle-orm|@kiji/db)"[[:space:]]*:' packages/core/package.json); then
    ng "core の package.json が Drizzle か @kiji/db に依存しています"
    echo "$hits"
    failed=1
  else
    ok "core は Drizzle と @kiji/db に依存していません"
  fi
fi

# public-worker と公開 API は、管理用のリポジトリの束（書き込みのメソッドを持つ）を作らない（ADR 0013）。
# 読み取りだけの束は createD1PublicRepositories / createPublicRepositories で作る
public_side=()
for d in apps/public-worker packages/api-public; do
  [ -d "$d" ] && public_side+=("$d")
done
if [ ${#public_side[@]} -gt 0 ]; then
  if hits=$(grep -rnwE 'createD1Repositories|createRepositories' "${public_side[@]}" \
      --include='*.ts' --exclude-dir=node_modules 2>/dev/null); then
    ng "public-worker・公開 API が管理用のリポジトリの束を作っています（createD1PublicRepositories を使う）"
    echo "$hits"
    failed=1
  else
    ok "public-worker・公開 API は読み取りだけのリポジトリの束を使っています"
  fi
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

# テスト用の DB と制約のテスト（@kiji/db/testing・@kiji/db/testing/constraints）をテスト以外から import していないか（ADR 0019）
# Node 専用の @libsql/client や vitest を使うので、Worker などの本番のコードに入ると、ビルドやデプロイのときに初めて壊れる
testing_dirs=()
for d in packages apps; do
  [ -d "$d" ] && testing_dirs+=("$d")
done
if [ ${#testing_dirs[@]} -gt 0 ]; then
  if hits=$(grep -rnE 'from ["'\'']@kiji/db/testing(/[^"'\'']*)?["'\'']' "${testing_dirs[@]}" \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules \
      --exclude='*.test.ts' --exclude='*.test.tsx' 2>/dev/null); then
    ng "テスト以外のコードが @kiji/db/testing を import しています（テスト用のものは *.test.ts からだけ使う）"
    echo "$hits"
    failed=1
  else
    ok "@kiji/db/testing はテストからだけ使われています"
  fi

  # cloudflare:test は @cloudflare/vitest-plugin がテストの実行中にだけ用意するモジュールで、本番の Worker では解決できない
  if hits=$(grep -rnE 'from ["'\'']cloudflare:test["'\'']' "${testing_dirs[@]}" \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules \
      --exclude='*.test.ts' --exclude='*.test.tsx' 2>/dev/null); then
    ng "テスト以外のコードが cloudflare:test を import しています（*.test.ts からだけ使う）"
    echo "$hits"
    failed=1
  else
    ok "cloudflare:test はテストからだけ使われています"
  fi
fi

# 採用しないと決めたライブラリ・機能（ADR 0001 / 0002）
src_dirs=()
for d in packages apps db; do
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
