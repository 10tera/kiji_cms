import type { Editor } from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";

/** 管理 API の Hono のコンテキストの型。アプリ（app.ts）とルート（routes/*）で共有する */
export interface AdminEnv {
  Variables: {
    adapters: Adapters;
    /**
     * 認証済みの DB の編集者（ADR 0025）。認証のミドルウェアを通ったあとのルートでは必ず入っている。
     * 作成者・更新者の記録には `editor.id` を、権限の判定（`can()`）には `editor.role` を使う
     */
    editor: Editor;
  };
}
