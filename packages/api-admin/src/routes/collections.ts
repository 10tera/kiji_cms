import {
  type Collection,
  collectionDeletionSchema,
  collectionUpdateSchema,
  formatInstant,
  newCollectionSchema,
} from "@kiji/core";
import {
  createCollection,
  deleteCollection,
  getCollection,
  listCollections,
  updateCollection,
} from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { type ErrorMapping, serviceErrorResponse } from "../error-response";
import { validateJson } from "../validate-json";
import { validateQuery } from "../validate-query";

const nameTakenError: ErrorMapping<"name_taken"> = {
  name_taken: {
    status: 409,
    message: "The collection name is already taken.",
  },
};

const notFoundError: ErrorMapping<"not_found"> = {
  not_found: { status: 404, message: "The collection was not found." },
};

/** `/api/collections`: コレクションの一覧・作成・取得・更新・削除（ADR 0015）。`:collection` は URL に使う名前 */
export const collectionRoutes = new Hono<AdminEnv>()
  .get("/", async (c) => {
    const result = await listCollections(c.get("adapters"), c.get("editor"));
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, forbiddenError);
    }
    return c.json({ collections: result.value.map(toSummaryJson) }, 200);
  })
  .post("/", validateJson(newCollectionSchema), async (c) => {
    const result = await createCollection(
      c.get("adapters"),
      c.get("editor"),
      c.req.valid("json"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...nameTakenError,
      });
    }
    return c.json(toCollectionJson(result.value), 201);
  })
  .get("/:collection", async (c) => {
    const result = await getCollection(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("collection"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
      });
    }
    return c.json(toCollectionJson(result.value), 200);
  })
  .patch("/:collection", validateJson(collectionUpdateSchema), async (c) => {
    const result = await updateCollection(
      c.get("adapters"),
      c.get("editor"),
      c.req.param("collection"),
      c.req.valid("json"),
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, {
        ...forbiddenError,
        ...notFoundError,
        ...nameTakenError,
        version_conflict: {
          status: 409,
          message: "The collection was updated elsewhere.",
        },
        invalid_request: {
          status: 400,
          message: "The request body is invalid.",
        },
        schema_change_rejected: {
          status: 422,
          message: "Some published contents do not satisfy the new schema.",
        },
      });
    }
    return c.json(toCollectionJson(result.value), 200);
  })
  // DELETE の本文は途中のプロキシなどに捨てられることがあるので、ID はクエリで受け取る
  .delete(
    "/:collection",
    validateQuery(collectionDeletionSchema),
    async (c) => {
      const result = await deleteCollection(
        c.get("adapters"),
        c.get("editor"),
        c.req.param("collection"),
        c.req.valid("query"),
      );
      if (!result.ok) {
        return serviceErrorResponse(c, result.error, {
          ...forbiddenError,
          ...notFoundError,
        });
      }
      return c.body(null, 204);
    },
  );

/** 一覧の 1 件。フィールド定義は 1 つを取るときにだけ返す（ADR 0015） */
function toSummaryJson(collection: Collection) {
  return {
    id: collection.id,
    name: collection.name,
    label: collection.label,
    kind: collection.kind,
    version: collection.version,
    createdAt: formatInstant(collection.createdAt),
    updatedAt: formatInstant(collection.updatedAt),
  };
}

function toCollectionJson(collection: Collection) {
  return {
    ...toSummaryJson(collection),
    fields: collection.fields,
    // 追加の画面で、使えない ID だと保存する前に伝えるために返す
    retiredFieldIds: collection.retiredFieldIds,
  };
}
