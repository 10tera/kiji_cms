import {
  type ContentValue,
  formatInstant,
  getPublishedContent,
  type PublishedContent,
} from "@kiji/core/public";
import { type Context, Hono } from "hono";
import type { PublicEnv } from "../env";
import { serviceErrorResponse } from "../error-response";

/** `/v1/:collection`・`/v1/:collection/:slug`: 公開中のコンテンツ（ADR 0010・0016） */
export const contentRoutes = new Hono<PublicEnv>()
  // オブジェクト形式の 1 件。リスト形式の一覧は次のサブタスクで足す（TODO.md Phase 1「公開 API」。それまでは 404）
  .get("/:collection", (c) =>
    respondWithContent(c, c.req.param("collection"), null),
  )
  .get("/:collection/:slug", (c) =>
    respondWithContent(c, c.req.param("collection"), c.req.param("slug")),
  );

async function respondWithContent(
  c: Context<PublicEnv>,
  collection: string,
  slug: string | null,
) {
  const result = await getPublishedContent(
    c.get("adapters"),
    collection,
    slug,
    // 2 回以上書かれたときに 1 つ目だけを見て通さないように、すべて渡す
    c.req.queries("locale") ?? [],
  );
  if (!result.ok) {
    return serviceErrorResponse(c, result.error, {
      invalid_request: {
        status: 400,
        message: "The query parameters are invalid.",
      },
      not_found: { status: 404, message: "The content was not found." },
    });
  }
  return c.json(toContentJson(result.value, c.req.url), 200);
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
