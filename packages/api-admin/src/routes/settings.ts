import { getSettings } from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { serviceErrorResponse } from "../error-response";

/** `/api/settings`: CMS 全体の設定（ADR 0032）。変更は Phase 2 で同じ URL に足す */
export const settingsRoutes = new Hono<AdminEnv>().get("/", async (c) => {
  const result = await getSettings(c.get("adapters"), c.get("editor"));
  if (!result.ok) {
    return serviceErrorResponse(c, result.error, forbiddenError);
  }
  return c.json(result.value, 200);
});
