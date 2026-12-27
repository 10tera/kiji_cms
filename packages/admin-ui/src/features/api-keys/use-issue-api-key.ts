import type { NewApiKey } from "@kiji/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { apiKeysQueryOptions, type IssuedApiKey } from "@/data/api-keys";
import { adminApi } from "@/shared/infrastructure/admin-api";

/** API キーを発行する。値を見せ終えたら `reset()` を呼んで、結果に入っている値を消す */
export function useIssueApiKey() {
  const queryClient = useQueryClient();
  const { queryKey } = apiKeysQueryOptions();
  return useMutation({
    // 既定ではオフラインの間は始まらず、つながったときに黙って発行される。すぐに失敗させる
    networkMode: "always",
    // reset() したあとに、キーの値をキャッシュに残さない
    gcTime: 0,
    mutationFn: (input: NewApiKey): Promise<IssuedApiKey> =>
      parseResponse(adminApi.api["api-keys"].$post({ json: input })),
    onSuccess: async () => {
      // 値を見せている間に取り直して 401 を受けると、ページの読み込み直しで値を失う。古くなった印だけを付け、
      // 取り直しは、値を見せ終えたあとに使う側が始める。発行の前に始まった取得（とそのやり直し）も止めておく
      await queryClient.cancelQueries({ queryKey });
      void queryClient.invalidateQueries({ queryKey, refetchType: "none" });
    },
    onError: () => {
      // 応答を受け取れなかっただけで、発行されていることもある
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
