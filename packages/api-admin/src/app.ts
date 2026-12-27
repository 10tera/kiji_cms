import { type Adapters, resolveEditor } from "@kiji/core/admin";
import { Hono } from "hono";
import type { AdminEnv } from "./env";
import { errorResponse, handleUnexpectedError } from "./error-response";
import { apiKeyRoutes } from "./routes/api-keys";
import { collectionRoutes } from "./routes/collections";
import { contentRoutes } from "./routes/contents";
import { meRoutes } from "./routes/me";
import { mediaRoutes } from "./routes/media";
import { settingsRoutes } from "./routes/settings";

/**
 * 管理 API の Hono アプリを作る。アダプタは Worker のエントリポイントでリクエストごとに組み立てて渡す（ADR 0007）。
 * 管理画面と同じホスト（admin.<domain>）の `/api/*` で動かす（docs/architecture.md「全体構成」）。
 */
export function createAdminApp(adapters: Adapters) {
  const app = new Hono<AdminEnv>().basePath("/api");
  app.onError(handleUnexpectedError);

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

  // ルートは .route() でつないだ戻り値を返す。管理画面の hc のクライアントは、この型（AdminApp）からルートの型を知る（ADR 0017）
  return app
    .route("/me", meRoutes)
    .route("/api-keys", apiKeyRoutes)
    .route("/collections", collectionRoutes)
    .route("/collections", contentRoutes)
    .route("/media", mediaRoutes)
    .route("/settings", settingsRoutes);
}

export type AdminApp = ReturnType<typeof createAdminApp>;
