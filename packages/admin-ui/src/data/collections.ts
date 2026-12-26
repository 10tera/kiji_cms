import { queryOptions } from "@tanstack/react-query";
import { type InferResponseType, parseResponse } from "hono/client";
import {
  adminApi,
  type AdminApiClient,
} from "@/shared/infrastructure/admin-api";

/** 一覧の 1 件。フィールド定義は含まない（ADR 0015） */
export type CollectionSummary = InferResponseType<
  AdminApiClient["api"]["collections"]["$get"],
  200
>["collections"][number];

/** すべてのコレクションを、作った順に取る。`client` はテストで差し替えるためのもの */
export function collectionsQueryOptions(client: AdminApiClient = adminApi) {
  return queryOptions({
    queryKey: ["collections"],
    queryFn: async ({ signal }): Promise<CollectionSummary[]> => {
      // 失敗はクライアントが例外にするので、parseResponse は成功した応答の型だけを取り出すために使う
      const body = await parseResponse(
        client.api.collections.$get({}, { init: { signal } }),
      );
      return body.collections;
    },
  });
}

/** フィールド定義を含む、コレクション 1 つ */
export type CollectionDetail = InferResponseType<
  AdminApiClient["api"]["collections"][":collection"]["$get"],
  200
>;

/**
 * コレクション 1 つを、フィールド定義と一緒に取る。`name` は URL に使う名前。
 * キーは一覧のキーから始まるので、一覧を無効にすると、こちらも無効になる
 */
export function collectionQueryOptions(
  name: string,
  client: AdminApiClient = adminApi,
) {
  return queryOptions({
    queryKey: ["collections", name],
    queryFn: ({ signal }): Promise<CollectionDetail> =>
      parseResponse(
        client.api.collections[":collection"].$get(
          { param: { collection: name } },
          { init: { signal } },
        ),
      ),
  });
}
