import type { PublicAdapters } from "@kiji/core/public";
import { Hono } from "hono";

export interface PublicEnv {
  Variables: {
    adapters: PublicAdapters;
  };
}

// 公開 API は読み取り専用（AGENTS.md の不変条件）。書き込みのルートを誤って足しても外から呼べないように、
// アプリの入口でメソッドを絞る。OPTIONS は CORS のプリフライトのために通す
const READ_METHODS = ["GET", "HEAD", "OPTIONS"];
const ALLOW_HEADER = READ_METHODS.join(", ");

/**
 * 公開 API の Hono アプリを作る。アダプタは Worker のエントリポイントでリクエストごとに組み立てて渡す（ADR 0007）。
 * 公開 API 用のホスト（api.<domain>）の `/v1/*` で動かす（docs/architecture.md「全体構成」）。
 *
 * API キーの検証は、API キーのテーブルと受け取り方を決めてから足す（Phase 1「公開 API」）。
 */
export function createPublicApp(adapters: PublicAdapters) {
  const app = new Hono<PublicEnv>().basePath("/v1");

  app.use(async (c, next) => {
    if (!READ_METHODS.includes(c.req.method)) {
      return c.body(null, 405, { Allow: ALLOW_HEADER });
    }
    c.set("adapters", adapters);
    return next();
  });

  return app;
}

export type PublicApp = ReturnType<typeof createPublicApp>;
