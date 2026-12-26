import { isMediaKey } from "@kiji/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env";
import { errorResponse } from "../error-response";

/**
 * `/v1/media/:key`: 画像のファイル（ADR 0010・0016）。サイトの `<img>` から直接読むので、API キーは求めない。
 * 訪問者のブラウザが画像ごとに呼ぶので、DB は読まず、ストレージにあるかだけで決める
 */
export const mediaRoutes = new Hono<PublicEnv>().get("/:key", async (c) => {
  const key = c.req.param("key");
  const file = isMediaKey(key)
    ? await c.get("adapters").storage.get(key)
    : null;
  if (!file) {
    return errorResponse(c, 404, "not_found", "The media was not found.");
  }
  return c.body(file.body, 200, {
    "Content-Type": file.contentType,
    "Content-Length": String(file.size),
    // 画像は差し替えができず、キーも変わらない（ADR 0016 の論点 6）
    "Cache-Control": "public, max-age=31536000, immutable",
    // アップロードで確かめるのは先頭のバイトだけなので、ブラウザに中身から HTML などと推測させない
    "X-Content-Type-Options": "nosniff",
  });
});
