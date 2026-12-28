import type { CollectionDeletion } from "@kiji/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  collectionQueryOptions,
  collectionsQueryOptions,
} from "@/data/collections";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { ApiError } from "@/shared/lib/api-error";
import { untilOffline } from "@/shared/lib/until-offline";

export interface DeleteCollectionInput extends CollectionDeletion {
  name: string;
}

/** コレクションを中身ごと削除し、一覧から外す */
export function useDeleteCollection() {
  const queryClient = useQueryClient();
  const { queryKey } = collectionsQueryOptions();
  return useMutation({
    mutationFn: async ({ id, name }: DeleteCollectionInput) => {
      await adminApi.api.collections[":collection"].$delete({
        param: { collection: name },
        query: { id },
      });
    },
    onSuccess: async (_, { id, name }) => {
      // 取り直しを待つ間も、消したコレクションを操作できないように、先に一覧から外す。
      // 進んでいる取得は古い内容で上書きしうるので、止めておく
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (collections) =>
        collections?.filter((collection) => collection.id !== id),
      );
      // 同じ名前で作り直したときに、消したコレクションのフィールドを見せない
      queryClient.removeQueries({
        queryKey: collectionQueryOptions(name).queryKey,
      });
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: async (error) => {
      // 一覧の内容が古かった（ほかの人が名前を変えた・消した）。失敗を見せる前に取り直しておく（オフラインになったら待たない）
      if (error instanceof ApiError && error.code === "not_found") {
        await untilOffline(queryClient.invalidateQueries({ queryKey }));
      }
    },
  });
}
