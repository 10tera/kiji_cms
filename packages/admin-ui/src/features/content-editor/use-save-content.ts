import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { saveContent, type SaveContentInput } from "./save-content";
import { storeContent } from "./use-content-actions";

/** コンテンツを保存・公開し、一覧を取り直す */
export function useSaveContent() {
  const queryClient = useQueryClient();
  return useMutation({
    // 読み込み直すと入力が消えるので、画面で案内する（ADR 0030）
    meta: { keepPageOnUnauthenticated: true },
    mutationFn: (input: SaveContentInput) => saveContent(adminApi, input),
    onSuccess: ({ saved }, { collection }) =>
      storeContent(queryClient, collection.name, saved),
  });
}
