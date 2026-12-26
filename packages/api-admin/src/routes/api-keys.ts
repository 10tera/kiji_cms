import { type ApiKey, formatInstant, newApiKeySchema } from "@kiji/core";
import { issueApiKey, listApiKeys, revokeApiKey } from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { serviceErrorResponse } from "../error-response";
import { validateJson } from "../validate-json";

/** `/api/api-keys`: 公開 API のキーの一覧・発行・失効（ADR 0015）。値（`key`）を返すのは発行の応答だけ */
export const apiKeyRoutes = new Hono<AdminEnv>()
  .get("/", async (c) => {
    const result = await listApiKeys(c.get("adapters"), c.get("editor"));
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    return c.json({ apiKeys: result.value.map(toApiKeyJson) }, 200);
  })
  .post("/", validateJson(newApiKeySchema), async (c) => {
    const result = await issueApiKey(
      c.get("adapters"),
      c.get("editor"),
      c.req.valid("json"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    // 平文のキーが、ブラウザや途中のキャッシュに残らないようにする
    c.header("Cache-Control", "no-store");
    return c.json(
      { ...toApiKeyJson(result.value), key: result.value.key },
      201,
    );
  })
  .delete("/:id", async (c) => {
    const result = await revokeApiKey(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("id"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        not_found: { status: 404, message: "The API key was not found." },
      });
    }
    return c.body(null, 204);
  });

function toApiKeyJson(apiKey: ApiKey) {
  return {
    id: apiKey.id,
    name: apiKey.name,
    keyPrefix: apiKey.keyPrefix,
    createdAt: formatInstant(apiKey.createdAt),
    revokedAt: apiKey.revokedAt && formatInstant(apiKey.revokedAt),
  };
}
