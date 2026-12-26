// リポジトリのテストを、Miniflare のローカルの D1 で流す（libSQL では packages/db/src/repositories.test.ts）。
// D1 と libSQL で同じテストが通ることで、Drizzle の D1 版と libSQL 版の挙動の差を見つける（ADR 0019）
import { TABLES_IN_DELETE_ORDER } from "@kiji/db/testing/constraints";
import { describeRepositories } from "@kiji/db/testing/repositories";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { createD1PublicRepositories, createD1Repositories } from "./database";

describeRepositories("D1", async () => {
  // 当て済みのマイグレーションは d1_migrations に記録されて飛ばされるので、毎回呼んでよい
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  // テストごとのストレージの分離に頼らず、行のない状態から始める
  await env.DB.batch(
    TABLES_IN_DELETE_ORDER.map((table) =>
      env.DB.prepare(`DELETE FROM ${table}`),
    ),
  );
  return {
    repositories: createD1Repositories(env.DB),
    publicRepositories: createD1PublicRepositories(env.DB),
    query: async (statement) => (await env.DB.prepare(statement).all()).results,
  };
});
