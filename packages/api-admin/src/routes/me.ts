import { getMe } from "@kiji/core/admin";
import { Hono } from "hono";
import type { AdminEnv } from "../env";

/**
 * `GET /api/me`: ログイン中の編集者と、その人ができる操作（ADR 0015・0020）。
 * 自分の情報を読むだけなので、権限の判定（`can()`）はしない。認証できない人は手前のミドルウェアで 401 になる
 */
export const meRoutes = new Hono<AdminEnv>().get("/", (c) =>
  c.json(getMe(c.get("editor"))),
);
