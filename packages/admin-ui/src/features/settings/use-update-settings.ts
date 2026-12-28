import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { settingsQueryOptions } from "@/data/settings";
import { adminApi } from "@/shared/infrastructure/admin-api";

/** CMS 全体の設定を変える。渡した項目だけを送る */
export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: { maxMediaSize: number }) =>
      parseResponse(adminApi.api.settings.$patch({ json: changes })),
    onSettled: () => {
      // 失敗しても、応答を受け取れなかっただけで保存されていることもある。応答の前にほかの画面へ移っていたら、そこで使っている設定（子のキーの、画像の上限も）を新しくする
      void queryClient.invalidateQueries({
        queryKey: settingsQueryOptions().queryKey,
      });
    },
  });
}
