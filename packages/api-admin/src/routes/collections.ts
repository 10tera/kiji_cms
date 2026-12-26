import {
  type Collection,
  formatInstant,
  newCollectionSchema,
} from "@kiji/core";
import {
  createCollection,
  getCollection,
  listCollections,
} from "@kiji/core/admin";
import { Hono } from "hono";
import { forbiddenError } from "../common-errors";
import type { AdminEnv } from "../env";
import { serviceErrorResponse } from "../error-response";
import { validateJson } from "../validate-json";

/** `/api/collections`: コレクションの一覧・作成・取得（ADR 0015）。`:collection` は URL に使う名前 */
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
        name_taken: {
          status: 409,
          message: "The collection name is already taken.",
        },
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
        not_found: { status: 404, message: "The collection was not found." },
      });
    }
    return c.json(toCollectionJson(result.value), 200);
  });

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
  return { ...toSummaryJson(collection), fields: collection.fields };
}
