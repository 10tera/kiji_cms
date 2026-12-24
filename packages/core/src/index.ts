// @kiji/core の入口（ADR 0013）。ドメインのモデルとルール、アダプタの部品のインターフェースと、どの環境でも同じ実装。
// ブラウザでも動くコードだけを置き、管理画面（admin-ui）はこの入口だけを使う。
// サービスとリポジトリの束は、管理用は `@kiji/core/admin`（src/admin.ts）、公開用は `@kiji/core/public`（src/public.ts）から使う。
export type {
  Auth,
  Clock,
  Editor,
  ResponseCache,
  Storage,
  StoredObject,
} from "./domain/adapters";
export { formatInstant, isInstantText, parseInstant } from "./domain/instant";
export type { Action, EditorRole } from "./domain/permissions";
export { actions, can, editorRoles } from "./domain/permissions";
export {
  formatPlainDate,
  isPlainDateText,
  parsePlainDate,
} from "./domain/plain-date";
export { createUuidV7 } from "./domain/uuid-v7";
export { noEditorAuth } from "./infrastructure/no-editor-auth";
export { noOpResponseCache } from "./infrastructure/no-op-response-cache";
export { readOnlyStorage } from "./infrastructure/read-only-storage";
export { systemClock } from "./infrastructure/system-clock";
