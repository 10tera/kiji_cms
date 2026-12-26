import { useMutation, useQueryClient } from "@tanstack/react-query";
import { contentListKey, contentQueryOptions } from "@/data/contents";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { saveContent, type SaveContentInput } from "./save-content";

/** コンテンツを保存・公開し、一覧を取り直す */
export function useSaveContent() {
  const queryClient = useQueryClient();
  return useMutation({
    // 読み込み直すと入力が消えるので、画面で案内する（ADR 0030）
    meta: { keepPageOnUnauthenticated: true },
    mutationFn: (input: SaveContentInput) => saveContent(adminApi, input),
    onSuccess: ({ saved }, { collection }) => {
      queryClient.setQueryData(
        contentQueryOptions(collection.name, saved.id).queryKey,
        saved,
      );
      // 保存は済んでいるので、一覧の取り直しは待たない
      void queryClient.invalidateQueries({
        queryKey: contentListKey(collection.name),
      });
    },
  });
}
