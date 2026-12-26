import type { Editor } from "../domain/editor";
import {
  type Action,
  actions,
  can,
  type EditorRole,
} from "../domain/permissions";

/** ログイン中の編集者と、その人ができる操作（`GET /api/me` の中身。ADR 0015・0020） */
export interface Me {
  id: string;
  email: string;
  role: EditorRole;
  /**
   * できる操作の一覧。管理画面はこれを見てボタンを出し分けるだけで、最終的な判断は操作ごとにサーバーが `can()` で行う
   */
  actions: Action[];
}

/**
 * ログイン中の編集者を、管理画面に返す形にする（ADR 0020）。できる操作は、サービスと同じ `can()` を操作ごとに呼んで作り、
 * 画面のボタンの出し分けとサーバーの判断がずれないようにする。認証基盤の ID（`authId`）は画面で使わないので返さない
 */
export function getMe(editor: Editor): Me {
  return {
    id: editor.id,
    email: editor.email,
    role: editor.role,
    actions: actions.filter((action) => can(editor, action)),
  };
}
