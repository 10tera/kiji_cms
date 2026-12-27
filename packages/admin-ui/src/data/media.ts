import { queryOptions } from "@tanstack/react-query";
import { type InferResponseType, parseResponse } from "hono/client";
import {
  adminApi,
  type AdminApiClient,
} from "@/shared/infrastructure/admin-api";

type MediaApi = AdminApiClient["api"]["media"];

/** 一覧の 1 ページ */
export type MediaPage = InferResponseType<MediaApi["$get"], 200>;

/** 一覧の 1 件 */
export type MediaSummary = MediaPage["media"][number];

/** 1 件と、使っているコンテンツ */
export type MediaDetail = InferResponseType<MediaApi[":id"]["$get"], 200>;

/** 一覧（すべてのページ）のキー */
export const mediaListKey = ["media", "list"] as const;

/** 一覧の 1 ページを、新しい順に取る */
export function mediaListQueryOptions(
  page: number,
  client: AdminApiClient = adminApi,
) {
  return queryOptions({
    queryKey: [...mediaListKey, page],
    queryFn: ({ signal }): Promise<MediaPage> =>
      parseResponse(
        client.api.media.$get(
          { query: { page: String(page) } },
          { init: { signal } },
        ),
      ),
  });
}

/** 1 件を、使っているコンテンツと一緒に取る */
export function mediaQueryOptions(
  id: string,
  client: AdminApiClient = adminApi,
) {
  return queryOptions({
    queryKey: ["media", "detail", id],
    queryFn: ({ signal }): Promise<MediaDetail> =>
      parseResponse(
        client.api.media[":id"].$get({ param: { id } }, { init: { signal } }),
      ),
  });
}

/** `<img>` で画像を読む URL（ADR 0028） */
export function mediaFileUrl(id: string): string {
  return adminApi.api.media[":id"].file.$path({ param: { id } });
}
