import { type PublicAdapters, verifyApiKey } from "@kiji/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "./env";
import { errorResponse, handleUnexpectedError } from "./error-response";
import { contentRoutes } from "./routes/contents";
import { mediaRoutes } from "./routes/media";

// 公開 API は読み取り専用（AGENTS.md の不変条件）。書き込みのルートを誤って足しても外から呼べないように、
// アプリの入口でメソッドを絞る。OPTIONS は CORS のプリフライトのために通す
const READ_METHODS = ["GET", "HEAD", "OPTIONS"];
const ALLOW_HEADER = READ_METHODS.join(", ");

/**
 * 公開 API の Hono アプリを作る。アダプタは Worker のエントリポイントでリクエストごとに組み立てて渡す（ADR 0007）。
 * 公開 API 用のホスト（api.<domain>）の `/v1/*` で動かす（docs/architecture.md「全体構成」）。
 *
 * 画像（`/v1/media/:key`）のほかは、すべてのリクエストに API キーを求める（ADR 0016）。ルートがないパスも、
 * キーがなければ 404 ではなく 401 になる。
 */
export function createPublicApp(adapters: PublicAdapters) {
  const app = new Hono<PublicEnv>().basePath("/v1");
  app.onError(handleUnexpectedError);

  app.use(async (c, next) => {
    if (!READ_METHODS.includes(c.req.method)) {
      return c.body(null, 405, { Allow: ALLOW_HEADER });
    }
    c.set("adapters", adapters);
    return next();
  });

  // キーを求めないので、下の認証のミドルウェアより前に置く
  app.route("/media", mediaRoutes);

  app.use(async (c, next) => {
    const value = readBearerToken(c.req.header("Authorization"));
    if (value === null || !(await verifyApiKey(adapters, value))) {
      // キーがない・違う・失効したを、応答で区別しない（キーが実在したかを教えないため）
      c.header("WWW-Authenticate", "Bearer");
      return errorResponse(
        c,
        401,
        "unauthenticated",
        "A valid API key is required.",
      );
    }
    return next();
  });

  // ルートのないパスも、ほかのエラーと同じ形にする（ADR 0016 の論点 6）
  app.notFound((c) =>
    errorResponse(c, 404, "not_found", "The endpoint was not found."),
  );

  return app.route("/", contentRoutes);
}

export type PublicApp = ReturnType<typeof createPublicApp>;

/** `Authorization: Bearer <キー>` のキーを取り出す。方式の名前は大文字と小文字を区別しない（RFC 9110） */
function readBearerToken(header: string | undefined): string | null {
  return header?.match(/^Bearer +(\S+)$/i)?.[1] ?? null;
}
