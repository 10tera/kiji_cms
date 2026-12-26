#!/usr/bin/env bash
# アーキテクチャの不変条件を機械的にチェックする（docs/architecture.md「移植性」）。
# - Cloudflare 非依存であるべきパッケージが Cloudflare 固有の API に触れていないか
# - 管理 API と公開 API のエラーの応答のファイルが同じか
# - 公開 API が @kiji/core/public のほかに kiji のパッケージを import していないか、管理画面が @kiji/core の入口だけを使っているか
# - テスト用のもの（@kiji/*/testing・src/testing.ts）をテスト以外から import していないか
# - core が Drizzle と @kiji/db に依存していないか
# - public-worker・公開 API が管理用のリポジトリの束（書き込みのメソッドを持つ）を作っていないか
# - 管理画面のコンポーネント（shared/ui・features の *.tsx）の隣にストーリーがあるか
# - 管理画面の機能（features）が、相対パスでほかの機能を import していないか（`@/` での import は oxlint で見る）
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

# import の指定子（引用符の中）が書かれた行を出す。$1 は指定子の先頭に当てる正規表現。
# テスト（*.test.ts）と、テストの土台（各パッケージの直下の src/testing.ts。Node 上のテストからだけ使う）は除く。
# 土台はパスで外す（grep の --exclude はファイル名だけを見るので、src/routes/testing.ts のようなものまで外れてしまう）。
# テストの土台を本番のコードが import していないことは、下の「テスト用のもの」のチェックで確かめる
# `import ... from`・`export ... from`・副作用だけの `import "..."`・動的な `import(...)`・`require(...)` と、
# 指定子だけが次の行に折り返された形（`import(` の次の行、複数行の `from` の次の行）に当たる。引用符は '・"・` を見る。
# 型だけの書き方（`import("...").X` の型の位置など）も当たるが、境界は型の import でも守る
import_lines() {
  local spec="$1"
  shift
  local q='["'\''`]'
  grep -rnE "((from|import|require)[[:space:]]*\(?[[:space:]]*|^[[:space:]]*)${q}${spec}" "$@" \
    --include='*.ts' --include='*.tsx' --exclude-dir=node_modules \
    --exclude='*.test.ts' --exclude='*.test.tsx' 2>/dev/null \
    | grep -vE '^(packages|apps)/[^/]+/src/testing\.ts:'
}

# a/b/../c を a/c にする（macOS の realpath には -m がないので、シェルだけで正規化する）。リポジトリの外に出たら .. を残す
normalize_path() {
  # 配列のスライス（${out[@]:0:n}）は、macOS の bash 3.2 だと IFS を変えたときに要素が崩れるので、長さを自分で数える
  local part n=0 result=''
  local -a out=()
  local IFS=/
  for part in $1; do
    case "$part" in
      '' | .) ;;
      ..)
        if [ "$n" -gt 0 ] && [ "${out[n - 1]}" != .. ]; then
          n=$((n - 1))
        else
          out[n]=..
          n=$((n + 1))
        fi
        ;;
      *)
        out[n]="$part"
        n=$((n + 1))
        ;;
    esac
  done
  local k
  for ((k = 0; k < n; k++)); do
    result+="${result:+/}${out[k]}"
  done
  echo "$result"
}

# 相対パスの import のうち、$1 のディレクトリ（パッケージ）の外を指すものを出す。
# TS は相対パスなら package.json の依存がなくても解決するので、`../../api-admin/src/...` のような import は型チェックでも止まらない
escaping_relative_imports() {
  local root="$1" line file spec target
  while IFS= read -r line; do
    file="${line%%:*}"
    spec=$(printf '%s\n' "$line" | sed -nE 's/.*["'\''`](\.\.?\/[^"'\''`]*)["'\''`].*/\1/p')
    [ -n "$spec" ] || continue
    target=$(normalize_path "$(dirname "$file")/$spec")
    case "$target/" in
      "$root"/*) ;;
      *) printf '%s\n' "$line" ;;
    esac
  done < <(import_lines '\.\.?/' "$root")
}

# 公開 API は読み取り専用（AGENTS.md の不変条件）。kiji のパッケージは @kiji/core/public からだけ import する（ADR 0013）。
# @kiji/core/public には書き込みのサービスを置かないので、ここで縛れば書き込み系の処理に届かない。
# @kiji/core（ドメイン）・@kiji/core/admin・api-admin・db も同じく禁止になる。使うドメインのものは src/public.ts から re-export する。
# 抜け道を塞ぐために、相対パスでパッケージの外のファイルを読むことと、package.json の依存に @kiji/core のほかの kiji のパッケージを
# 足すこと（pnpm は依存にないパッケージを解決しないので、別のパッケージを import する入口になる）も禁止する。
# devDependencies はテストとテストの土台（src/testing.ts が使う @kiji/db など）のためのものなので、dependencies だけを見る
if [ -d packages/api-public ]; then
  if hits=$(import_lines '@kiji/' packages/api-public | grep -vE '["'\''`]@kiji/core/public["'\''`]'); then
    ng "公開 API が @kiji/core/public のほかに kiji のパッケージを import しています（公開 API は読み取り専用。ADR 0013）"
    echo "$hits"
    failed=1
  elif hits=$(escaping_relative_imports packages/api-public) && [ -n "$hits" ]; then
    ng "公開 API が相対パスでパッケージの外のファイルを import しています（@kiji/core/public を通す。ADR 0013）"
    echo "$hits"
    failed=1
  elif hits=$(awk '/^  "dependencies"[[:space:]]*:/ { inside = 1; next } inside && /^  }/ { inside = 0 } inside' packages/api-public/package.json \
      | grep -E '"@kiji/[^"]*"[[:space:]]*:' | grep -vE '"@kiji/core"[[:space:]]*:'); then
    ng "公開 API の package.json が @kiji/core のほかに kiji のパッケージに依存しています（ADR 0013）"
    echo "$hits"
    failed=1
  else
    ok "公開 API は kiji のパッケージを @kiji/core/public からだけ import しています"
  fi
fi

# 管理画面はブラウザで動くので、core は @kiji/core（ドメイン）だけを使う。サービスの入口（@kiji/core/admin・/public）や
# core の中のファイルは import しない（ADR 0013・0017）。api-admin は `import type` でだけ読む（ADR 0017）が、
# 値か型かは grep では見分けにくいので、ここでは縛らず、.oxlintrc.json の no-restricted-imports（allowTypeImports）で見る
if [ -d packages/admin-ui ]; then
  if hits=$(import_lines '@kiji/core/' packages/admin-ui); then
    ng "管理画面が @kiji/core 以外の core の入口を import しています（@kiji/core だけを使う。ADR 0013）"
    echo "$hits"
    failed=1
  else
    ok "管理画面は core を @kiji/core からだけ import しています"
  fi
fi

# テスト用のもの（@kiji/db/testing・@kiji/db/testing/constraints などの `@kiji/*/testing` の入口と、各パッケージの
# src/testing.ts）を、テストとテストの土台のほかから import していないか（ADR 0019）。
# Node 専用の @libsql/client や vitest を使うので、Worker などの本番のコードに入ると、ビルドやデプロイのときに初めて壊れる
testing_dirs=()
for d in packages apps; do
  [ -d "$d" ] && testing_dirs+=("$d")
done
if [ ${#testing_dirs[@]} -gt 0 ]; then
  if hits=$(import_lines '(@kiji/[^/"'\''`]+/testing|(\.\.?/)+([^"'\''`]*/)?testing(\.[cm]?[jt]s)?)(["'\''`]|/)' "${testing_dirs[@]}"); then
    ng "テスト以外のコードがテスト用のもの（@kiji/*/testing・src/testing.ts）を import しています（*.test.ts と src/testing.ts からだけ使う）"
    echo "$hits"
    failed=1
  else
    ok "テスト用のもの（@kiji/*/testing・src/testing.ts）はテストからだけ使われています"
  fi

  # メモリ上のストレージと固定の時刻は、どの環境でも同じ実装なので @kiji/core から出しているが、テストのためのもの。
  # Worker や API の本体で使うと、保存したものがリクエストごとに消えたり時刻が進まなかったりしても、エラーにならない
  if hits=$(grep -rnwE 'createMemoryStorage|fixedClock' apps packages/api-admin packages/api-public \
      --include='*.ts' --include='*.tsx' --exclude-dir=node_modules \
      --exclude='*.test.ts' --exclude='*.test.tsx' 2>/dev/null \
      | grep -vE '^(packages|apps)/[^/]+/src/testing\.ts:'); then
    ng "Worker・API の本体がテスト用のアダプタ（createMemoryStorage・fixedClock）を使っています"
    echo "$hits"
    failed=1
  else
    ok "テスト用のアダプタ（createMemoryStorage・fixedClock）はテストからだけ使われています"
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

# エラーの応答の形は管理 API と公開 API でそろえる（ADR 0015・0016）。共有のパッケージを作らずに同じファイルを 2 か所に置いて
# いるので、core を import する行（@kiji/core と @kiji/core/public で違う）のほかが同じかを確かめる
for f in error-response.ts error-response.test.ts; do
  a="packages/api-admin/src/$f"
  b="packages/api-public/src/$f"
  [ -f "$a" ] && [ -f "$b" ] || continue
  if hits=$(diff <(grep -v '@kiji/core' "$a") <(grep -v '@kiji/core' "$b")); then
    ok "エラーの応答: $a と $b は同じです"
  else
    ng "エラーの応答: $a と $b の中身が違います（両方を同じにそろえる）"
    echo "$hits"
    failed=1
  fi
done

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

# 管理画面のコンポーネントの隣にストーリーを置く（ADR 0019。ストーリーが表示・操作・a11y のテストを兼ねる）。
# 対象は部品（src/shared/ui）と機能（src/features）の *.tsx。ルート（src/routes）と入口（src/app）は、画面を組み立てるだけなので
# 対象にせず、E2E で確かめる
ui_src=packages/admin-ui/src
if [ -d "$ui_src" ]; then
  missing=()
  checked=0
  # テスト（*.test.tsx）はコンポーネントではないので除く。features はまだないことがあるので、ないディレクトリのエラーは捨てる
  while IFS= read -r f; do
    checked=$((checked + 1))
    [ -f "${f%.tsx}.stories.tsx" ] || missing+=("$f")
  done < <(find "$ui_src/shared/ui" "$ui_src/features" -name '*.tsx' ! -name '*.stories.tsx' ! -name '*.test.tsx' 2>/dev/null | sort)
  if [ "$checked" -eq 0 ]; then
    # 部品の置き場所が変わって対象が 0 件のまま通るのを防ぐ
    ng "管理画面のコンポーネントが 1 つも見つかりません（$ui_src/shared/ui を移したら、このチェックの対象も直す）"
    failed=1
  elif [ ${#missing[@]} -gt 0 ]; then
    ng "管理画面のコンポーネントの隣にストーリー（*.stories.tsx）がありません（ADR 0019）"
    printf '%s\n' "${missing[@]}"
    failed=1
  else
    ok "管理画面のコンポーネント（${checked} 個）には、すべて隣にストーリーがあります"
  fi
fi

# features 同士の import を禁止する（ADR 0017）。`@/features/...` での import は .oxlintrc.json の no-restricted-imports で
# 禁止しているが、相対パス（`../other/...`）は oxlint の設定では表せないので、ここで import 先のディレクトリを解決して確かめる
features_dir=packages/admin-ui/src/features
if [ -d "$features_dir" ]; then
  features_abs=$(cd "$features_dir" && pwd)
  cross=()
  while IFS= read -r hit; do
    file=${hit%%:*}
    rest=${hit#*:}
    lineno=${rest%%:*}
    feature=${file#"$features_dir"/}
    feature=${feature%%/*}
    # 1 行に import が 2 つある場合に備えて、行の中の相対パスをすべて見る
    while IFS= read -r spec; do
      [ -n "$spec" ] || continue
      # import 先のディレクトリ（`..` や `.` そのものはディレクトリ、それ以外はファイルかディレクトリなので親を見る）
      case "${spec##*/}" in
        . | ..) target_dir=$spec ;;
        *) target_dir=$(dirname "$spec") ;;
      esac
      resolved=$(cd "$(dirname "$file")/$target_dir" 2>/dev/null && pwd) || resolved=""
      case "$resolved/" in
        "$features_abs/$feature/"*) ;;
        *) cross+=("$file:$lineno: $spec") ;;
      esac
    done < <(printf '%s' "$rest" | grep -oE "['\"]\.{1,2}(/[^'\"]*)?['\"]" | tr -d "'\"")
  done < <(grep -rnE "(from|import)[[:space:]]*\(?[[:space:]]*['\"]\.{1,2}(/|['\"])" "$features_dir" \
      --include='*.ts' --include='*.tsx' 2>/dev/null)
  if [ ${#cross[@]} -gt 0 ]; then
    ng "管理画面の機能が、相対パスで自分の外を import しています。ほかの機能は import せず（共通のものは shared か data に置く）、shared・data などは @/ で import する（ADR 0017）"
    printf '%s\n' "${cross[@]}"
    failed=1
  else
    ok "管理画面の機能は、相対パスで自分の外を import していません"
  fi
else
  ok "管理画面の機能の相対パスの import: features がまだありません（スキップ）"
fi

exit $failed
