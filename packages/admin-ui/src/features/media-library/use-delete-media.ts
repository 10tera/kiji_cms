import { useMutation, useQueryClient } from "@tanstack/react-query";
import { mediaListKey, type MediaPage, mediaQueryOptions } from "@/data/media";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { ApiError } from "@/shared/lib/api-error";
import { untilOffline } from "@/shared/lib/until-offline";

/** 画像を削除し、一覧を取り直す */
export function useDeleteMedia() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await adminApi.api.media[":id"].$delete({ param: { id } });
    },
    onSuccess: async (_, id) => {
      // 取り直しを待つ間に、消した画像を見せない。進んでいる取得は古い内容で上書きしうるので、止めておく
      await queryClient.cancelQueries({ queryKey: mediaListKey });
      queryClient.setQueriesData<MediaPage>(
        { queryKey: mediaListKey },
        (page) => page && withoutMedia(page, id),
      );
      void queryClient.invalidateQueries({ queryKey: mediaListKey });
    },
    onError: async (error, id) => {
      // 開いたあとで、使われたか消された。失敗を見せる前に取り直しておく（オフラインになったら待たない）
      if (
        error instanceof ApiError &&
        (error.code === "media_in_use" || error.code === "not_found")
      ) {
        void queryClient.invalidateQueries({ queryKey: mediaListKey });
        await untilOffline(
          queryClient.invalidateQueries({
            queryKey: mediaQueryOptions(id).queryKey,
          }),
        );
      }
    },
  });
}

function withoutMedia(page: MediaPage, id: string): MediaPage {
  const media = page.media.filter((item) => item.id !== id);
  const removed = page.media.length - media.length;
  return { ...page, media, totalCount: page.totalCount - removed };
}
