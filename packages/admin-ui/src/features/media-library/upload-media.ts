import { parseResponse } from "hono/client";
import type { PreparedImage } from "@/data/prepare-image";
import type { AdminApiClient } from "@/shared/infrastructure/admin-api";

/** 画像を 1 枚、本文にそのまま入れて送る（ADR 0015 の論点 4） */
export function uploadMedia(
  client: AdminApiClient,
  { filename, blob, width, height }: PreparedImage,
) {
  return parseResponse(
    client.api.media.$post(
      { query: { filename, width: String(width), height: String(height) } },
      { init: { body: blob, headers: { "Content-Type": blob.type } } },
    ),
  );
}
