import type { Repositories } from "@kiji/core/admin";
import type { PublicRepositories } from "@kiji/core/public";
import { createApiKeyRepository } from "./api-key-repository";
import { createCollectionRepository } from "./collection-repository";
import { createContentRepository } from "./content-repository";
import type { Database } from "./database";
import { createEditorRepository } from "./editor-repository";
import { createMediaRepository } from "./media-repository";
import { createPublicApiKeyRepository } from "./public-api-key-repository";
import { createPublicContentRepository } from "./public-content-repository";
import { createSettingsRepository } from "./settings-repository";

/**
 * `Database`（D1 や libSQL の Drizzle）から、管理用のリポジトリの束を作る（ADR 0013）。
 * Worker などの入口が、作った束を `Adapters` の `repositories` に入れる。
 * 集約ごとのリポジトリは、それを使う機能を作るときにここへ足していく。
 */
export function createRepositories(database: Database): Repositories {
  return {
    apiKeys: createApiKeyRepository(database),
    editors: createEditorRepository(database),
    collections: createCollectionRepository(database),
    contents: createContentRepository(database),
    media: createMediaRepository(database),
    settings: createSettingsRepository(database),
  };
}

/**
 * `Database` から、公開 API 用のリポジトリの束を作る（ADR 0013）。読み取りのメソッドだけを持つものを組み立てる。
 * 管理用の束を渡し回さないのは、型を絞っても実行時には書き込みのメソッドが残るため
 */
export function createPublicRepositories(
  database: Database,
): PublicRepositories {
  const collections = createCollectionRepository(database);
  const settings = createSettingsRepository(database);
  return {
    apiKeys: createPublicApiKeyRepository(database),
    // 管理用と同じ読み取りは、そのメソッドだけを包んで渡す
    collections: { findByName: (name) => collections.findByName(name) },
    contents: createPublicContentRepository(database),
    settings: { getDefaultLocale: () => settings.getDefaultLocale() },
  };
}
