import type { PublicApiKeyRepository } from "@kiji/core/public";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "./database";
import { apiKeys } from "./schema";

/** 公開 API が照合に使う、読み取りだけの API キーのリポジトリの Drizzle による実装（ADR 0016） */
export function createPublicApiKeyRepository({
  db,
}: Database): PublicApiKeyRepository {
  return {
    async isActive(keyHash) {
      const row = await db
        .select({ id: apiKeys.id })
        .from(apiKeys)
        .where(and(eq(apiKeys.keyHash, keyHash), isNull(apiKeys.revokedAt)))
        .get();
      return row !== undefined;
    },
  };
}
