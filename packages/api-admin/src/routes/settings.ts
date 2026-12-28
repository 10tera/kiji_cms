import { settingsChangesSchema } from "@kiji/core";
import { getSettings, updateSettings } from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { serviceErrorResponse } from "../error-response";
import { validateJson } from "../validate-json";

/** `/api/settings`: CMS 全体の設定（ADR 0032・0034）。タイムゾーンの変更は Phase 2 で足す */
export const settingsRoutes = new Hono<AdminEnv>()
  .get("/", async (c) => {
    const result = await getSettings(c.get("adapters"), c.get("editor"));
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    return c.json(result.value, 200);
  })
  .patch("/", validateJson(settingsChangesSchema), async (c) => {
    const result = await updateSettings(
      c.get("adapters"),
      c.get("editor"),
      c.req.valid("json"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    return c.json(result.value, 200);
  });
