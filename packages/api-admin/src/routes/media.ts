import { formatInstant, type Media, mediaUploadParamsSchema } from "@kiji/core";
import { uploadMedia } from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { errorResponse, serviceErrorResponse } from "../error-response";
import { validateQuery } from "../validate-query";

/** `/api/media`: メディア（画像）のアップロード（ADR 0015 の論点 4）。本文にファイルをそのまま入れて送る */
export const mediaRoutes = new Hono<AdminEnv>().post(
  "/",
  validateQuery(mediaUploadParamsSchema),
  async (c) => {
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
  },
);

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
