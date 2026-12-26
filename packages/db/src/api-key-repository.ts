import { type ApiKey, err, formatInstant, ok, parseInstant } from "@kiji/core";
import type { ApiKeyRepository } from "@kiji/core/admin";
import { desc, eq, sql } from "drizzle-orm";
import type { Database } from "./database";
import { apiKeys } from "./schema";

/** API キーの管理用のリポジトリの Drizzle による実装（ADR 0014・0016） */
export function createApiKeyRepository({ db }: Database): ApiKeyRepository {
  return {
    async list() {
      const rows = await db
        .select({
          // ハッシュは照合にだけ使うので読まない
          id: apiKeys.id,
          name: apiKeys.name,
          keyPrefix: apiKeys.keyPrefix,
          createdAt: apiKeys.createdAt,
          revokedAt: apiKeys.revokedAt,
        })
        .from(apiKeys)
        .orderBy(desc(apiKeys.createdAt), desc(apiKeys.id));
      return rows.map(toApiKey);
    },

    async insert(apiKey, keyHash) {
      await db.insert(apiKeys).values({
        id: apiKey.id,
        name: apiKey.name,
        keyHash,
        keyPrefix: apiKey.keyPrefix,
        createdAt: formatInstant(apiKey.createdAt),
        revokedAt: apiKey.revokedAt && formatInstant(apiKey.revokedAt),
      });
    },

    async revoke(id, revokedAt) {
      // 1 つの文で「まだなら入れる」を行い、2 回目や同時の失効で最初の日時を上書きしない。
      // 発行と失効を処理したサーバーの時計がずれて発行日時より前になると CHECK 制約で失効できないので、発行日時まで繰り上げる
      const row = await db
        .update(apiKeys)
        .set({
          revokedAt: sql`coalesce(${apiKeys.revokedAt}, max(${apiKeys.createdAt}, ${formatInstant(revokedAt)}))`,
        })
        .where(eq(apiKeys.id, id))
        .returning({ id: apiKeys.id })
        .get();
      return row ? ok(undefined) : err({ code: "not_found" });
    },
  };
}

function toApiKey(row: Omit<typeof apiKeys.$inferSelect, "keyHash">): ApiKey {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.keyPrefix,
    createdAt: parseInstant(row.createdAt),
    revokedAt: row.revokedAt === null ? null : parseInstant(row.revokedAt),
  };
}
