import {
  type ContentValue,
  formatInstant,
  getPublishedCollection,
  getPublishedContent,
  parsePublishedContentParams,
  parsePublishedListParams,
  type PublishedContent,
} from "@kiji/core/public";
import { type Context, Hono } from "hono";
import type { PublicEnv } from "../env";
import { type ErrorMapping, serviceErrorResponse } from "../error-response";

const errors: ErrorMapping<"invalid_request" | "not_found"> = {
  invalid_request: {
    status: 400,
    message: "The query parameters are invalid.",
  },
  not_found: { status: 404, message: "The content was not found." },
};

/** `/v1/:collection`・`/v1/:collection/:slug`: 公開中のコンテンツ（ADR 0010・0016） */
export const contentRoutes = new Hono<PublicEnv>()
  // リスト形式は一覧、オブジェクト形式はその 1 件
  .get("/:collection", async (c) => {
    const params = parsePublishedListParams(readQuery(c));
    if (!params.ok) {
      return serviceErrorResponse(c, params.error, errors);
    }
    const { offset, limit } = params.value;
    const result = await getPublishedCollection(
      c.get("adapters"),
      c.req.param("collection"),
      params.value,
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, errors);
    }
    if (result.value.kind === "object") {
      return c.json(toContentJson(result.value.content, c.req.url), 200);
    }
    const { contents, totalCount } = result.value.page;
    return c.json(
      {
        contents: contents.map((content) => toContentJson(content, c.req.url)),
        totalCount,
        offset,
        limit,
      },
      200,
    );
  })
  .get("/:collection/:slug", async (c) => {
    const params = parsePublishedContentParams(readQuery(c));
    if (!params.ok) {
      return serviceErrorResponse(c, params.error, errors);
    }
    const result = await getPublishedContent(
      c.get("adapters"),
      c.req.param("collection"),
      c.req.param("slug"),
      params.value,
    );
    if (!result.ok) {
      return serviceErrorResponse(c, result.error, errors);
    }
    return c.json(toContentJson(result.value, c.req.url), 200);
  });

/** クエリを読む。2 回以上書かれた項目は配列のままにする */
function readQuery(c: Context) {
  return Object.fromEntries(
    Object.entries(c.req.queries()).map(([name, values]) => [
      name,
      values.length > 1 ? values : (values[0] ?? ""),
    ]),
  );
}

/** フィールドを一番上の階層に並べる（ADR 0016 の論点 2）。システムの項目の名前はフィールドの ID に使えないので、重ならない */
function toContentJson(content: PublishedContent, requestUrl: string) {
  const fields = Object.entries(content.data).map(
    ([id, value]) => [id, toValueJson(value, content, requestUrl)] as const,
  );
  return {
    id: content.id,
    slug: content.slug,
    createdAt: formatInstant(content.createdAt),
    updatedAt: formatInstant(content.updatedAt),
    publishedAt: formatInstant(content.publishedAt),
    revisedAt: formatInstant(content.revisedAt),
    ...Object.fromEntries(fields),
  };
}

function toValueJson(
  value: ContentValue | null,
  { id, images }: PublishedContent,
  requestUrl: string,
) {
  if (value === null || typeof value !== "object") {
    return value;
  }
  const image = images.get(value.mediaId);
  if (!image) {
    // 使われている画像は DB が消させない（ADR 0014）ので、ないのは予想できない障害
    throw new Error(
      `画像がメディア一覧にありません: ${value.mediaId}（${id}）`,
    );
  }
  // リクエストを受けたホストをもとにした絶対 URL（ADR 0016 の論点 6）
  const path = `/v1/media/${encodeURIComponent(image.key)}`;
  return {
    url: new URL(path, requestUrl).href,
    alt: value.alt,
    width: image.width,
    height: image.height,
  };
}
