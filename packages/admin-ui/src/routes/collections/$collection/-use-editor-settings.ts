import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import type { CollectionDetail } from "@/data/collections";
import { settingsQueryOptions } from "@/data/settings";
import { hasDateTimeField } from "@/features/content-editor";

/**
 * 記事の作成と編集の画面で使う、CMS の設定（ADR 0032）。日時のフィールドがあるときだけ、取れるまで開くのを待つ。
 * あるかは定義を取るまで分からないので、待ち時間が延びないように、定義と一緒に取り始める
 */
export function useEditorSettings(
  collection: CollectionDetail | undefined,
  /** フォームを開いたか。開いたら、離れるまで取り直さない */
  isOpened: boolean,
) {
  const queryClient = useQueryClient();
  const settings = useQuery({ ...settingsQueryOptions(), enabled: !isOpened });
  const isNeeded = collection !== undefined && hasDateTimeField(collection);
  // 待たずに開いたら、残りの取得は取り消す。あとから 401 が届くと、ページを読み込み直して入力が消える
  useEffect(() => {
    if (isOpened) {
      void queryClient.cancelQueries({
        queryKey: settingsQueryOptions().queryKey,
      });
    }
  }, [isOpened, queryClient]);
  return {
    isReady: !isNeeded || (settings.isFetchedAfterMount && settings.isSuccess),
    timeZone: settings.data?.timeZone,
    error: isNeeded ? settings.error : null,
    refetch: settings.refetch,
  };
}
