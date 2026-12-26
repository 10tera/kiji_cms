// @kiji/db の公開 API。リポジトリの Drizzle による実装と、それを作るための `Database` の型（ADR 0013）。
// テーブルの定義は `@kiji/db/schema` から使う（Drizzle を作る入口と、テストだけが使う）。
export type { Database } from "./database";
export { createPublicRepositories, createRepositories } from "./repositories";
