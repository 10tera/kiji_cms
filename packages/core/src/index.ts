// @kiji/core の入口（ADR 0013）。ドメインのモデルとルール、アダプタの部品のインターフェースと、どの環境でも同じ実装。
// ブラウザでも動くコードだけを置き、管理画面（admin-ui）はこの入口だけを使う。
// サービスとリポジトリの束は、管理用は `@kiji/core/admin`（src/admin.ts）、公開用は `@kiji/core/public`（src/public.ts）から使う。
export type {
  Auth,
  AuthIdentity,
  Clock,
  ResponseCache,
  Storage,
  StoredObject,
} from "./domain/adapters";
export type { ApiKey, NewApiKey } from "./domain/api-key";
export {
  apiKeyPrefix,
  createApiKeyValue,
  hashApiKey,
  newApiKeySchema,
} from "./domain/api-key";
export type {
  Collection,
  CollectionChanges,
  CollectionDeletion,
  CollectionKind,
  CollectionUpdate,
  NewCollection,
} from "./domain/collection";
export {
  collectionDeletionSchema,
  collectionKinds,
  collectionUpdateSchema,
  newCollectionSchema,
} from "./domain/collection";
export {
  collectionNameSchema,
  reservedCollectionNames,
} from "./domain/collection-name";
export type { ErrorLogEntry } from "./domain/error-log";
export { toErrorLog } from "./domain/error-log";
export type {
  Content,
  ContentChanges,
  ContentListParams,
  ContentListQuery,
  ContentOrderKey,
  ContentPage,
  ContentStatus,
  DraftInput,
  SlugInput,
  NewContent,
  NewContentInput,
  PublishInput,
  UnpublishInput,
} from "./domain/content";
export {
  contentListParamsSchema,
  contentStatus,
  contentStatuses,
  draftInputSchema,
  slugInputSchema,
  newContentSchema,
  publishContent,
  publishInputSchema,
  saveDraft,
  unpublishContent,
  unpublishInputSchema,
} from "./domain/content";
export type {
  ContentData,
  ContentStage,
  ContentValue,
  ImageValue,
} from "./domain/content-data";
export {
  collectMediaIds,
  createContentDataSchema,
  fieldDefault,
  maxContentDataBytes,
  storedContentDataSchema,
} from "./domain/content-data";
export type { Editor } from "./domain/editor";
export type { Field, FieldType } from "./domain/field";
export {
  fieldDescriptionSchema,
  fieldIdSchema,
  fieldSchema,
  fieldsSchema,
  fieldTypes,
  labelSchema,
  maxFields,
  reservedFieldIds,
  storedFieldsSchema,
} from "./domain/field";
export type {
  NewFieldCondition,
  SchemaChangeCheck,
  SchemaChangeConflict,
  SchemaChangeConflicts,
} from "./domain/schema-change";
export {
  findSchemaChangeProblems,
  MAX_LISTED_CONFLICTS,
} from "./domain/schema-change";
export type { ImageType } from "./domain/image-type";
export {
  detectImageType,
  IMAGE_HEAD_LENGTH,
  imageTypes,
} from "./domain/image-type";
export { formatInstant, isInstantText, parseInstant } from "./domain/instant";
export { localeSchema } from "./domain/locale";
export { timeZoneSchema } from "./domain/time-zone";
export type {
  Media,
  MediaListParams,
  MediaPage,
  MediaUploadParams,
  MediaUsage,
  MediaUsages,
} from "./domain/media";
export {
  MAX_LISTED_USAGES,
  MAX_MEDIA_SIZE,
  maxMediaSizeSchema,
  mediaListParamsSchema,
  mediaUploadParamsSchema,
} from "./domain/media";
export type { Action, EditorRole } from "./domain/permissions";
export { actions, can, editorRoles } from "./domain/permissions";
export {
  formatPlainDate,
  isPlainDateText,
  parsePlainDate,
} from "./domain/plain-date";
export type { Result, ServiceError } from "./domain/result";
export { err, ok } from "./domain/result";
export { settingsChangesSchema } from "./domain/settings";
export { slugSchema } from "./domain/slug";
export { createUuidV7 } from "./domain/uuid-v7";
export { fixedClock } from "./infrastructure/fixed-clock";
export { createMemoryStorage } from "./infrastructure/memory-storage";
export { noOpResponseCache } from "./infrastructure/no-op-response-cache";
export { systemClock } from "./infrastructure/system-clock";
