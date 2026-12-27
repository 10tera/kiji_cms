import {
  type Content,
  contentListParamsSchema,
  contentStatus,
  draftInputSchema,
  formatInstant,
  newContentSchema,
  publishInputSchema,
  slugInputSchema,
  unpublishInputSchema,
} from "@kiji/core";
import {
  changeContentSlug,
  createContent,
  deleteContent,
  getContent,
  listContents,
  publishContent,
  saveContentDraft,
  unpublishContent,
} from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { type ErrorMapping, serviceErrorResponse } from "../error-response";
import { validateJson } from "../validate-json";
import { validateQuery } from "../validate-query";

const notFoundError: ErrorMapping<"not_found"> = {
  not_found: {
    status: 404,
    message: "The collection or the content was not found.",
  },
};

const invalidRequestError: ErrorMapping<"invalid_request"> = {
  invalid_request: { status: 400, message: "The request body is invalid." },
};

const slugTakenError: ErrorMapping<"slug_taken"> = {
  slug_taken: { status: 409, message: "The slug is already taken." },
};

const contentTooLargeError: ErrorMapping<"content_too_large"> = {
  content_too_large: {
    status: 413,
    message: "The content is too large.",
  },
};

const validationFailedError: ErrorMapping<"validation_failed"> = {
  validation_failed: {
    status: 422,
    message: "The content does not match the collection's fields.",
  },
};

const mediaNotFoundError: ErrorMapping<"media_not_found"> = {
  media_not_found: {
    status: 422,
    message: "Some images are not in the media library.",
  },
};

const versionConflictError: ErrorMapping<"version_conflict"> = {
  version_conflict: {
    status: 409,
    message: "The content was updated elsewhere.",
  },
};

/**
 * `/api/collections/:collection/contents`: コンテンツの一覧・作成・取得・保存・スラッグの変更・公開・非公開・削除（ADR 0015）。
 * `:collection` は URL に使う名前、`:id` は内部の ID。オブジェクト形式も同じエンドポイントを使う
 */
export const contentRoutes = new Hono<AdminEnv>()
  .get(
    "/:collection/contents",
    validateQuery(contentListParamsSchema),
    async (c) => {
      const params = c.req.valid("query");
      const result = await listContents(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        params,
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
        });
      }
      return c.json(
        {
          contents: result.value.contents.map(toContentJson),
          totalCount: result.value.totalCount,
          page: params.page,
          limit: params.limit,
        },
        200,
      );
    },
  )
  .post("/:collection/contents", validateJson(newContentSchema), async (c) => {
    const result = await createContent(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("collection"),
      c.req.valid("json"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
        ...invalidRequestError,
        ...contentTooLargeError,
        ...validationFailedError,
        ...slugTakenError,
        content_exists: {
          status: 409,
          message: "The object collection already has its content.",
        },
        ...mediaNotFoundError,
      });
    }
    return c.json(toContentJson(result.value), 201);
  })
  .get("/:collection/contents/:id", async (c) => {
    const result = await getContent(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("collection"),
      c.req.param("id"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
      });
    }
    return c.json(toContentJson(result.value), 200);
  })
  .put(
    "/:collection/contents/:id/draft",
    validateJson(draftInputSchema),
    async (c) => {
      const result = await saveContentDraft(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        c.req.param("id"),
        c.req.valid("json"),
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
          ...versionConflictError,
          ...contentTooLargeError,
          ...validationFailedError,
          ...mediaNotFoundError,
        });
      }
      return c.json(toContentJson(result.value), 200);
    },
  )
  .patch(
    "/:collection/contents/:id/slug",
    validateJson(slugInputSchema),
    async (c) => {
      const result = await changeContentSlug(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        c.req.param("id"),
        c.req.valid("json"),
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
          ...invalidRequestError,
          ...slugTakenError,
        });
      }
      return c.json(toContentJson(result.value), 200);
    },
  )
  .post(
    "/:collection/contents/:id/publish",
    validateJson(publishInputSchema),
    async (c) => {
      const result = await publishContent(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        c.req.param("id"),
        c.req.valid("json"),
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
          ...versionConflictError,
          ...contentTooLargeError,
          ...validationFailedError,
          ...mediaNotFoundError,
          no_draft: {
            status: 409,
            message: "The content has no draft to publish.",
          },
        });
      }
      return c.json(toContentJson(result.value), 200);
    },
  )
  .post(
    "/:collection/contents/:id/unpublish",
    validateJson(unpublishInputSchema),
    async (c) => {
      const result = await unpublishContent(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        c.req.param("id"),
        c.req.valid("json"),
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
          ...versionConflictError,
          ...mediaNotFoundError,
          not_published: {
            status: 409,
            message: "The content is not published.",
          },
        });
      }
      return c.json(toContentJson(result.value), 200);
    },
  )
  .delete("/:collection/contents/:id", async (c) => {
    const result = await deleteContent(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("collection"),
      c.req.param("id"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
      });
    }
    return c.body(null, 204);
  });

function toContentJson(content: Content) {
  return {
    id: content.id,
    slug: content.slug,
    locale: content.locale,
    status: contentStatus(content),
    draft: content.draft,
    published: content.published,
    version: content.version,
    createdAt: formatInstant(content.createdAt),
    createdBy: content.createdBy,
    updatedAt: formatInstant(content.updatedAt),
    updatedBy: content.updatedBy,
    publishedAt: content.publishedAt && formatInstant(content.publishedAt),
    revisedAt: content.revisedAt && formatInstant(content.revisedAt),
  };
}
