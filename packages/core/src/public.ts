// @kiji/core/public の入口（ADR 0013）。公開 API（api-public）と public-worker が使う。
// 公開用の読み取りサービスと、それに渡すアダプタ・読み取りだけのリポジトリの束を置く。
// サービスは機能を作るときにここへ足していく。公開 API が書き込みに触れないように、管理用のものはここから出さない。
// api-public は `@kiji/core` を直接 import しない（ADR 0013）。api-public が使うドメインのもの（Result の型、
// 公開済みとみなす条件、日時の変換など）は、必要になったものだけをここから re-export する。
export type { PublicAdapters } from "./domain/adapters";
export {
  getPublishedCollection,
  getPublishedContent,
} from "./application/published-contents";
export { verifyApiKey } from "./application/verify-api-key";
export type {
  PublicApiKeyRepository,
  PublicContentRepository,
  PublicRepositories,
} from "./domain/repositories";
export type { PublishedContent } from "./domain/content";
export {
  parsePublishedContentParams,
  parsePublishedListParams,
} from "./domain/content";
export type { ContentValue } from "./domain/content-data";
export { toErrorLog } from "./domain/error-log";
export { formatInstant } from "./domain/instant";
export type { Result, ServiceError } from "./domain/result";
export { err, ok } from "./domain/result";
// public-worker が PublicAdapters を組み立てるときにだけ使う部品。どの環境でも同じ実装だが、管理側では使わないのでここに置く
export { noEditorAuth } from "./infrastructure/no-editor-auth";
export { readOnlyStorage } from "./infrastructure/read-only-storage";
export { isMediaKey } from "./domain/media";
