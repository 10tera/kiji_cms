import type { EditorRole } from "./permissions";

/**
 * 管理画面の利用者（ADR 0011・0025）。初めて管理 API にアクセスしたときに `editors` に登録される。
 * 認証の結果（`AuthIdentity`）とは別の型で、作成者・更新者の記録には `id` を使う
 */
export interface Editor {
  /** UUID v7（ADR 0014）。作成者・更新者の列はこの ID を参照する */
  readonly id: string;
  /** 認証基盤での ID（Access の JWT の `sub`）。メールアドレスは変わりうるので、編集者を見分けるのはこちら */
  readonly authId: string;
  readonly email: string;
  readonly role: EditorRole;
  /** 初めてアクセスした日時 */
  readonly createdAt: Temporal.Instant;
}
