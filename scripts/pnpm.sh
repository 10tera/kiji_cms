#!/usr/bin/env bash
# pnpm のラッパー。pnpm が PATH にない環境（mise を activate していないシェル、
# AI エージェントの実行環境、git フックなど）でも mise 経由で実行する。
#   bash scripts/pnpm.sh exec oxlint ...
source "$(dirname "$0")/lib.sh"
pnpm_cmd "$@"
