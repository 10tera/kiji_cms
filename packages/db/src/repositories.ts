import type { Repositories } from "@kiji/core";
import type { Database } from "./database";

/**
 * `Database`（D1 や libSQL の Drizzle）から、core のリポジトリの束を作る（ADR 0013）。
 * Worker などの入口が、作った束を `Adapters` の `repositories` に入れる。
 * 集約ごとのリポジトリは、それを使う機能を作るときにここへ足していく。
 */
export function createRepositories(_database: Database): Repositories {
  return {};
}
