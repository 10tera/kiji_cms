import { queryOptions } from "@tanstack/react-query";
import { type InferResponseType, parseResponse } from "hono/client";
import {
  adminApi,
  type AdminApiClient,
} from "@/shared/infrastructure/admin-api";

type ApiKeysApi = AdminApiClient["api"]["api-keys"];

/** 一覧の 1 件。値は含まない */
export type ApiKeySummary = InferResponseType<
  ApiKeysApi["$get"],
  200
>["apiKeys"][number];

/** 発行したばかりのキー。値（`key`）を受け取れるのはこの応答だけ（ADR 0011） */
export type IssuedApiKey = InferResponseType<ApiKeysApi["$post"], 201>;

/** 失効したものも含めて、すべてのキーを新しい順に取る */
export function apiKeysQueryOptions(client: AdminApiClient = adminApi) {
  return queryOptions({
    queryKey: ["api-keys"],
    queryFn: async ({ signal }): Promise<ApiKeySummary[]> => {
      const body = await parseResponse(
        client.api["api-keys"].$get({}, { init: { signal } }),
      );
      return body.apiKeys;
    },
  });
}
