// 権限の判定（ADR 0020）。サービスは操作の最初に必ず `can()` を呼ぶ。最終的な判断はサーバーで行い、
// 管理画面は `GET /api/me` で受け取ったできる操作の一覧を、ボタンの出し分けにだけ使う。

/** 編集者の役割。使い分けは Phase 3 で始め、MVP では全員が `admin`（ADR 0020） */
export const editorRoles = ["admin", "editor", "viewer"] as const;
export type EditorRole = (typeof editorRoles)[number];

/**
 * 権限を確かめる操作の一覧。管理 API のエンドポイント（ADR 0015）と、ADR 0020 の役割の表に対応する
 * （`settings:*` は、役割の表で管理者に許す「設定」から。読むのは ADR 0032、変えるエンドポイントは Phase 2 で足す）。
 * Phase 3 で役割ごとに分けられるように、ADR 0020 の役割の表で扱いが分かれうるもの
 * （たとえば編集と公開、編集と削除）は別の操作にしてある。
 */
export const actions = [
  "collection:read",
  "collection:create",
  "collection:update",
  "collection:delete",
  "content:read",
  "content:create",
  // 下書きの保存とスラッグの変更
  "content:update",
  // 公開と非公開
  "content:publish",
  "content:delete",
  "media:read",
  "media:upload",
  "media:delete",
  "apiKey:read",
  "apiKey:create",
  "apiKey:revoke",
  "settings:read",
  "settings:update",
] as const;
export type Action = (typeof actions)[number];

/**
 * 役割ごとに許す操作。`editor`・`viewer` に何を許すかは Phase 3「チーム利用」で決める。
 * それまでは、まだ決めていない権限を与えないように、安全側に倒してすべて拒否する（MVP では全員が `admin` なので困らない）。
 */
const allowedActions: ReadonlyMap<EditorRole, ReadonlySet<Action>> = new Map([
  ["admin", new Set(actions)],
  ["editor", new Set()],
  ["viewer", new Set()],
]);

/**
 * この編集者がこの操作をしてよいか。
 * 型の上ではありえないが、知らない役割が渡ってきたときも例外で落とさず拒否する（安全側に倒す）。
 */
export function can(editor: { role: EditorRole }, action: Action): boolean {
  return allowedActions.get(editor.role)?.has(action) ?? false;
}
