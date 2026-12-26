import type { NewCollection } from "@kiji/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { collectionsQueryOptions } from "@/data/collections";
import { adminApi } from "@/shared/infrastructure/admin-api";

/** コレクションを作り、一覧を取り直す */
export function useCreateCollection() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: NewCollection) => {
      await adminApi.api.collections.$post({ json: input });
    },
    onSuccess: () => {
      // 作成は済んでいるので、一覧の取り直しは待たない（遅れても失敗しても、作成の結果には関わらない）
      void queryClient.invalidateQueries({
        queryKey: collectionsQueryOptions().queryKey,
      });
    },
  });
}
