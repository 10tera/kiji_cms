// 公開 API のリクエスト単位のテスト（app.request()）の土台（ADR 0019）。Node 上のテストからだけ使う。
// リポジトリは本物（メモリ上の libSQL に本番と同じマイグレーションを当てた DB）を使う。
// 本番のコードからは import しない（scripts/check-boundaries.sh で確かめる）。型は tsconfig.node.json で確かめる。
// テスト用のコードなので、@kiji/core/public のほかのパッケージ（@kiji/core・@kiji/db）も import してよい。
// Drizzle は db パッケージの中でだけ使う（ADR 0013）ので、DB そのものは返さない。公開 API には書き込みの経路がないので、
// 行を入れる補助は @kiji/db/testing に置き、ここから呼ぶ

import {
  createMemoryStorage,
  fixedClock,
  type Media,
  noOpResponseCache,
  type Storage,
} from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import {
  noEditorAuth,
  type PublicAdapters,
  readOnlyStorage,
} from "@kiji/core/public";
import { createPublicRepositories } from "@kiji/db";
import {
  createTestAdminRepositories,
  createTestDatabase,
  insertTestApiKey,
} from "@kiji/db/testing";
import { createPublicApp, type PublicApp } from "./app";

/** 既定の現在時刻（公開予約の記事が公開済みかどうかの判定に使う） */
export const TEST_NOW = Temporal.Instant.from("2026-12-24T00:00:00Z");

export interface TestPublicApp {
  app: PublicApp;
  /** アプリに渡したアダプタ */
  adapters: PublicAdapters;
  /**
   * 書き込めるストレージ。アプリには public-worker と同じく `readOnlyStorage` で包んで渡すので、
   * テストでメディアを置くときはこちらに `put` する
   */
  storage: Storage;
  /** 有効な API キーを付けて GET する */
  get: (path: string) => Promise<Response>;
  /** API キーを足して値を返す。`revokedAt` を渡すと、失効したキーにする */
  insertApiKey: (revokedAt?: Temporal.Instant) => Promise<string>;
  /** 記事などを用意するための管理用のリポジトリの束。アプリには渡していない */
  adminRepositories: Repositories;
  /** 幅 1200・高さ 630 の画像をメディア一覧に入れる。ファイルは置かない */
  insertMedia: (
    media: Pick<Media, "id" | "key" | "createdBy">,
  ) => Promise<void>;
  /** DB を閉じる。テストの終わり（afterEach）で呼ぶ */
  close: () => void;
}

/**
 * テスト用のアダプタで公開 API のアプリを作る。public-worker と同じく、リポジトリは読み取りだけの束、
 * ストレージは読み取り専用で包み、編集者は認証しない。時刻は `TEST_NOW` に止まる。
 * リポジトリとストレージのほかは `overrides` で差し替えられる
 */
export async function createTestPublicApp(
  overrides: Partial<Omit<PublicAdapters, "repositories" | "storage">> = {},
): Promise<TestPublicApp> {
  const { db, close } = await createTestDatabase();
  const storage = createMemoryStorage();
  const adapters: PublicAdapters = {
    repositories: createPublicRepositories({
      db,
      batch: (queries) => db.batch(queries),
    }),
    storage: readOnlyStorage(storage),
    cache: noOpResponseCache,
    auth: noEditorAuth,
    clock: fixedClock(TEST_NOW),
    ...overrides,
  };
  const app = createPublicApp(adapters);
  const adminRepositories = createTestAdminRepositories(db);
  const insertApiKey = (revokedAt?: Temporal.Instant) =>
    insertTestApiKey(db, TEST_NOW, revokedAt);
  const headers = { Authorization: `Bearer ${await insertApiKey()}` };
  return {
    app,
    adapters,
    storage,
    get: async (path) => app.request(path, { headers }),
    insertApiKey,
    adminRepositories,
    insertMedia: (media) =>
      adminRepositories.media.insert({
        ...media,
        filename: "test.webp",
        contentType: "image/webp",
        size: 1,
        width: 1200,
        height: 630,
        createdAt: TEST_NOW,
      }),
    close,
  };
}
