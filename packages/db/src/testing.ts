// テスト用の DB（ADR 0012・0019）。Node 上のテストで、メモリ上の libSQL に本番と同じマイグレーションを当てて使う。
// 本番のコード（Worker の入口など）からは import しない。@libsql/client は devDependencies に置いている。
import { fileURLToPath } from "node:url";
import {
  apiKeyPrefix,
  createApiKeyValue,
  createUuidV7,
  formatInstant,
  hashApiKey,
} from "@kiji/core";
import type { Repositories } from "@kiji/core/admin";
import { createClient } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { createRepositories } from "./repositories";
import * as schema from "./schema";

const MIGRATIONS_FOLDER = fileURLToPath(
  new URL("../migrations", import.meta.url),
);

export type TestDatabase = LibSQLDatabase<typeof schema>;

/**
 * メモリ上の libSQL に `migrations/` の全マイグレーションを当てた DB を作る。呼ぶたびに別の DB になる。
 * 行はマイグレーションで入るもの（設定の既定値）だけで、本番の D1 にマイグレーションを当てた直後と同じ状態から始まる。
 * 外部キーの制約を有効にする（D1 は既定で有効だが、SQLite は既定で無効なので、そろえないと D1 との挙動がずれる）。
 * テストが終わったら `close()` で閉じる。
 */
export async function createTestDatabase(): Promise<{
  db: TestDatabase;
  close: () => void;
}> {
  const client = createClient({ url: ":memory:" });
  const db = drizzle(client, { schema });
  // D1 はマイグレーションも外部キーの制約が効いたまま当てるので、マイグレーションの前に有効にしてそろえる
  await client.execute("PRAGMA foreign_keys = ON");
  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  return { db, close: () => client.close() };
}

/** 公開 API のテストのために API キーを入れ、キーの値を返す。`revokedAt` を渡すと、失効したキーにする */
export async function insertTestApiKey(
  db: TestDatabase,
  createdAt: Temporal.Instant,
  revokedAt?: Temporal.Instant,
): Promise<string> {
  const value = createApiKeyValue();
  await db.insert(schema.apiKeys).values({
    id: createUuidV7(createdAt),
    name: "テスト用",
    keyHash: await hashApiKey(value),
    keyPrefix: apiKeyPrefix(value),
    createdAt: formatInstant(createdAt),
    revokedAt: revokedAt && formatInstant(revokedAt),
  });
  return value;
}

/** 公開 API のテストで記事などを用意するための、管理用のリポジトリの束。公開 API のアプリには渡さない */
export function createTestAdminRepositories(db: TestDatabase): Repositories {
  return createRepositories({ db, batch: (queries) => db.batch(queries) });
}

/** 幅 1200・高さ 630 の画像をメディア一覧に入れる（メディアのリポジトリがまだないので、行を直接入れる） */
export async function insertTestMedia(
  db: TestDatabase,
  { id, key, createdBy }: { id: string; key: string; createdBy: string },
): Promise<void> {
  await db.insert(schema.media).values({
    id,
    key,
    filename: "test.webp",
    contentType: "image/webp",
    size: 1,
    width: 1200,
    height: 630,
    createdAt: "2026-12-24T00:00:00.000Z",
    createdBy,
  });
}
