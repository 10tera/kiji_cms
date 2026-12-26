#!/usr/bin/env bash
# CI がすべて成功した PR だけを main にマージする。main にはブランチ保護がないので、AI はマージに必ずこれを使う。
#   bash scripts/merge-pr.sh <PR 番号>
set -euo pipefail
source "$(dirname "$0")/lib.sh"
cd "$REPO_ROOT"

pr="${1:?PR 番号を指定してください}"
# .github/workflows/ci.yml のジョブ名。ジョブを足したり名前を変えたりしたら、ここも合わせる
required=(verify ui e2e)

fail() {
  ng "$*"
  exit 1
}

read -r state base head < <(gh pr view "$pr" --json state,baseRefName,headRefOid -q '"\(.state) \(.baseRefName) \(.headRefOid)"')
[ "$state" = OPEN ] || fail "PR #$pr は開いていません（$state）"
[ "$base" = main ] || fail "PR #$pr のマージ先が main ではありません（$base）"

# CI は push した時点の main との組み合わせしか確かめていないので、遅れていたら取り込んで CI をやり直す
check_up_to_date() {
  local behind
  behind=$(gh api "repos/{owner}/{repo}/compare/main...$head" -q .behind_by)
  [ "$behind" = 0 ] || fail "main より $behind コミット遅れています。main を取り込んで push してから、もう一度実行してください"
}
check_up_to_date

# push の直後は、チェックがまだ登録されていないことがある
for _ in $(seq 30); do
  [ "$(gh pr view "$pr" --json statusCheckRollup -q '.statusCheckRollup | length')" -ge "${#required[@]}" ] && break
  sleep 2
done
gh pr checks "$pr" --watch --fail-fast || fail "CI が成功していません"

passed=$(gh pr checks "$pr" --json name,bucket -q '.[] | select(.bucket == "pass") | .name')
for name in "${required[@]}"; do
  grep -qx "$name" <<<"$passed" || fail "必須のチェック $name が成功していません"
done

# CI を待っている間に、ほかの PR がマージされたかもしれない
check_up_to_date
gh pr merge "$pr" --merge --match-head-commit "$head"
ok "PR #$pr をマージしました"
