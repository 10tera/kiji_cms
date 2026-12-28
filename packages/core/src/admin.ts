// @kiji/core/admin の入口（ADR 0013）。管理 API（api-admin）と admin-worker が使う。
// 管理用のサービスと、それに渡すアダプタ・リポジトリの束を置く。サービスは機能を作るときにここへ足していく。
// ドメインのモデルとルールは `@kiji/core` から使う。
export type { Adapters } from "./domain/adapters";
export type {
  ApiKeyRepository,
  CollectionRepository,
  ContentRepository,
  EditorRepository,
  MediaRepository,
  Repositories,
  SettingsRepository,
} from "./domain/repositories";
export type { IssuedApiKey } from "./application/api-keys";
export { issueApiKey, listApiKeys, revokeApiKey } from "./application/api-keys";
export {
  createCollection,
  deleteCollection,
  getCollection,
  listCollections,
  updateCollection,
} from "./application/collections";
export {
  createContent,
  deleteContent,
  getContent,
  listContents,
  publishContent,
  changeContentSlug,
  saveContentDraft,
  unpublishContent,
} from "./application/contents";
export type { Me } from "./application/get-me";
export { getMe } from "./application/get-me";
export type { MediaDetail } from "./application/media";
export {
  deleteMedia,
  getMedia,
  getMediaFile,
  listMedia,
  uploadMedia,
} from "./application/media";
export type { Settings } from "./application/settings";
export { getSettings, updateSettings } from "./application/settings";
export { resolveEditor } from "./application/resolve-editor";
