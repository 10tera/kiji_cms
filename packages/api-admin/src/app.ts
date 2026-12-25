import type { Editor } from "@kiji/core";
import { type Adapters, resolveEditor } from "@kiji/core/admin";
import { Hono } from "hono";
import { errorResponse } from "./error-response";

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

/**
 * 管理 API の Hono アプリを作る。アダプタは Worker のエントリポイントでリクエストごとに組み立てて渡す（ADR 0007）。
 * 管理画面と同じホスト（admin.<domain>）の `/api/*` で動かす（docs/architecture.md「全体構成」）。
 */
export function createAdminApp(adapters: Adapters) {
  const app = new Hono<AdminEnv>().basePath("/api");

  // すべてのルートで編集者を特定する。Cloudflare Access の前段の保護とは別に、Worker 側でも検証する
  // （docs/architecture.md「認証・セキュリティ」の多層防御）。認証できたら DB の編集者を引き、初めてなら登録する（ADR 0025）
  app.use(async (c, next) => {
    const identity = await adapters.auth.authenticate(c.req.raw);
    if (!identity) {
      // 管理画面は 401 を受けたらページを読み込み直し、Access のログインに戻す（ADR 0015 の論点 5）
      return errorResponse(
        c,
        401,
        "unauthenticated",
        "Authentication required.",
      );
    }
    const editor = await resolveEditor(adapters, identity);
    c.set("adapters", adapters);
    c.set("editor", editor);
    return next();
  });

  return app;
}

export type AdminApp = ReturnType<typeof createAdminApp>;
