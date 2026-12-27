import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiKeysQueryOptions } from "@/data/api-keys";
import { adminApi } from "@/shared/infrastructure/admin-api";

/** API キーを失効させ、一覧を取り直す */
export function useRevokeApiKey() {
  const queryClient = useQueryClient();
  const { queryKey } = apiKeysQueryOptions();
  return useMutation({
    // 既定ではオフラインの間は始まらず、つながったときに黙って失効する。すぐに失敗させる
    networkMode: "always",
    mutationFn: async (id: string) => {
      await adminApi.api["api-keys"][":id"].$delete({ param: { id } });
    },
    onSuccess: async (_, id) => {
      // 取り直しを待つ間も、失効させたキーを有効と見せない。進んでいる取得は古い内容で上書きしうるので、止めておく
      await queryClient.cancelQueries({ queryKey });
      // 正しい失効日時は取り直しで入る
      const revokedAt = Temporal.Now.instant().toString();
      queryClient.setQueryData(queryKey, (apiKeys) =>
        apiKeys?.map((apiKey) =>
          apiKey.id === id && apiKey.revokedAt === null
            ? { ...apiKey, revokedAt }
            : apiKey,
        ),
      );
    },
    // 応答を受け取れなかっただけで、失効していることもあるので、失敗しても取り直す
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
