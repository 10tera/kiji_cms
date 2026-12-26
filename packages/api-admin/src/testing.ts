// 管理 API のリクエスト単位のテスト（app.request()）の土台（ADR 0019）。Node 上のテストからだけ使う。
// リポジトリは本物（メモリ上の libSQL に本番と同じマイグレーションを当てた DB）を使い、サービスはこのテストで確かめる。
// 本番のコードからは import しない（scripts/check-boundaries.sh で確かめる）。型は tsconfig.node.json で確かめる。
// Drizzle は db パッケージの中でだけ使う（ADR 0013）ので、DB そのものは返さない。行を直接入れる補助が要るときは @kiji/db/testing に置く
import {
  type AuthIdentity,
  createMemoryStorage,
  fixedClock,
  noOpResponseCache,
} from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";
import { createRepositories } from "@kiji/db";
import { createTestDatabase } from "@kiji/db/testing";
import { type AdminApp, createAdminApp } from "./app";

/** 既定の認証の結果。初めてのリクエストで、この人が編集者として登録される */
export const TEST_IDENTITY: AuthIdentity = {
  authId: "test-editor",
  email: "editor@example.com",
};

/** 既定の現在時刻 */
export const TEST_NOW = Temporal.Instant.from("2026-12-24T00:00:00Z");

export interface TestAdminApp {
  app: AdminApp;
  /** アプリに渡したアダプタ。テストの中で保存したものを確かめるときに使う */
  adapters: Adapters;
  /** DB を閉じる。テストの終わり（afterEach）で呼ぶ */
  close: () => void;
}

/**
 * テスト用のアダプタで管理 API のアプリを作る。既定では、`TEST_IDENTITY` として認証され、時刻は `TEST_NOW` に止まり、
 * ストレージはメモリ上、キャッシュは何もしない。リポジトリのほかは `overrides` で差し替えられる
 */
export async function createTestAdminApp(
  overrides: Partial<Omit<Adapters, "repositories">> = {},
): Promise<TestAdminApp> {
  const { db, close } = await createTestDatabase();
  const adapters: Adapters = {
    repositories: createRepositories({
      db,
      batch: (queries) => db.batch(queries),
    }),
    storage: createMemoryStorage(),
    cache: noOpResponseCache,
    auth: { authenticate: async () => TEST_IDENTITY },
    clock: fixedClock(TEST_NOW),
    ...overrides,
  };
  return { app: createAdminApp(adapters), adapters, close };
}
