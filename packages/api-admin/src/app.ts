import type { Editor } from "@kiji/core";
import type { Adapters } from "@kiji/core/admin";
import { Hono } from "hono";

export interface AdminEnv {
  Variables: {
    adapters: Adapters;
    /** 認証済みの編集者。認証のミドルウェアを通ったあとのルートでは必ず入っている */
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
  // （docs/architecture.md「認証・セキュリティ」の多層防御）
  app.use(async (c, next) => {
    const editor = await adapters.auth.authenticate(c.req.raw);
    if (!editor) {
      // エラーのレスポンスの形（本文の JSON）は、管理 API の設計と一緒に決める
      return c.body(null, 401);
    }
    c.set("adapters", adapters);
    c.set("editor", editor);
    return next();
  });

  return app;
}

export type AdminApp = ReturnType<typeof createAdminApp>;
