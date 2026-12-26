import {
  formatInstant,
  type Media,
  mediaListParamsSchema,
  mediaUploadParamsSchema,
} from "@kiji/core";
import {
  deleteMedia,
  getMedia,
  listMedia,
  uploadMedia,
} from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import {
  type ErrorMapping,
  errorResponse,
  serviceErrorResponse,
} from "../error-response";
import { validateQuery } from "../validate-query";

const notFoundError: ErrorMapping<"not_found"> = {
  not_found: { status: 404, message: "The media was not found." },
};

/** `/api/media`: メディア（画像）の一覧・アップロード・取得・削除（ADR 0015）。アップロードは、本文にファイルをそのまま入れて送る */
export const mediaRoutes = new Hono<AdminEnv>()
  .get("/", validateQuery(mediaListParamsSchema), async (c) => {
    const params = c.req.valid("query");
    const result = await listMedia(c.get("adapters"), c.get("editor"), params);
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    return c.json(
      {
        media: result.value.media.map(toMediaJson),
        totalCount: result.value.totalCount,
        page: params.page,
        limit: params.limit,
      },
      200,
    );
  })
  .get("/:id", async (c) => {
    const result = await getMedia(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("id"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
      });
    }
    const { usages, usageCount } = result.value;
    return c.json({ ...toMediaJson(result.value), usages, usageCount }, 200);
  })
  .delete("/:id", async (c) => {
    const result = await deleteMedia(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("id"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
        media_in_use: { status: 409, message: "The media is in use." },
      });
    }
    return c.body(null, 204);
  })
  .post("/", validateQuery(mediaUploadParamsSchema), async (c) => {
    // 長さの分からないストリームは R2 が拒否するので、読み始める前に断る
    const contentLength = c.req.header("Content-Length");
    if (contentLength === undefined) {
      return errorResponse(
        c,
        411,
        "length_required",
        "The Content-Length header is required.",
      );
    }
    if (!/^[0-9]+$/.test(contentLength)) {
      return errorResponse(
        c,
        400,
        "invalid_request",
        "The Content-Length header is invalid.",
      );
    }
    const size = Number(contentLength);
    const { body } = c.req.raw;
    if (!body || size === 0) {
      return errorResponse(
        c,
        400,
        "invalid_request",
        "The request body is empty.",
      );
    }

    const result = await uploadMedia(
      c.get("adapters"),
      c.get("editor"),
      c.req.valid("query"),
      { contentType: c.req.header("Content-Type") ?? "", size, body },
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        file_too_large: { status: 413, message: "The file is too large." },
        unsupported_media_type: {
          status: 415,
          message:
            "The file must be a JPEG, PNG, WebP, GIF, or AVIF image that matches its Content-Type.",
        },
      });
    }
    return c.json(toMediaJson(result.value), 201);
  });

function toMediaJson(media: Media) {
  return {
    id: media.id,
    key: media.key,
    filename: media.filename,
    contentType: media.contentType,
    size: media.size,
    width: media.width,
    height: media.height,
    createdAt: formatInstant(media.createdAt),
    createdBy: media.createdBy,
  };
}
