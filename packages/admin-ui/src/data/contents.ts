import type { ContentStatus } from "@kiji/core";
import { queryOptions } from "@tanstack/react-query";
import { type InferResponseType, parseResponse } from "hono/client";
import {
  adminApi,
  type AdminApiClient,
} from "@/shared/infrastructure/admin-api";
import { collectionQueryOptions } from "./collections";

type ContentsApi =
  AdminApiClient["api"]["collections"][":collection"]["contents"];

/** 一覧の 1 ページ */
export type ContentPage = InferResponseType<ContentsApi["$get"], 200>;

/** 最後のページの番号。1 件もなければ 1 */
export function lastPageOf({
  totalCount,
  limit,
}: Pick<ContentPage, "totalCount" | "limit">): number {
  return Math.max(1, Math.ceil(totalCount / limit));
}

/** コンテンツ 1 件。下書きと公開中の中身、版を含む */
export type ContentDetail = InferResponseType<ContentsApi[":id"]["$get"], 200>;

/** コレクションのコンテンツの一覧（すべてのページ）のキー。コレクションのキーから始まるので、消したときに一緒に消える */
export function contentListKey(collectionName: string) {
  return [
    ...collectionQueryOptions(collectionName).queryKey,
    "contents",
    "list",
  ] as const;
}

/** 一覧のどこを取るか。`status` を省くと、すべての状態 */
interface ContentListParams {
  page: number;
  status?: ContentStatus | undefined;
}

/** コンテンツの一覧の 1 ページを、更新が新しい順に取る */
export function contentsQueryOptions(
  collectionName: string,
  { page, status }: ContentListParams,
  client: AdminApiClient = adminApi,
) {
  return queryOptions({
    queryKey: [...contentListKey(collectionName), { page, status }],
    queryFn: ({ signal }): Promise<ContentPage> =>
      parseResponse(
        client.api.collections[":collection"].contents.$get(
          {
            param: { collection: collectionName },
            query: { page: String(page), status },
          },
          { init: { signal } },
        ),
      ),
  });
}

/** コンテンツ 1 件を取る。`id` は内部の ID */
export function contentQueryOptions(
  collectionName: string,
  id: string,
  client: AdminApiClient = adminApi,
) {
  return queryOptions({
    queryKey: [
      ...collectionQueryOptions(collectionName).queryKey,
      "contents",
      "detail",
      id,
    ],
    queryFn: ({ signal }): Promise<ContentDetail> =>
      parseResponse(
        client.api.collections[":collection"].contents[":id"].$get(
          { param: { collection: collectionName, id } },
          { init: { signal } },
        ),
      ),
  });
}
