import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import {
  type ContentDetail,
  contentListKey,
  contentQueryOptions,
} from "@/data/contents";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { refetchLatest } from "@/shared/lib/refetch-latest";

interface ContentTarget {
  collectionName: string;
  id: string;
}

export interface UnpublishContentInput extends ContentTarget {
  /** 確認したときに見ていた版。ほかの人が更新していたら、確認した内容と違うので非公開にしない */
  version: number;
}

export type DeleteContentInput = ContentTarget;

export interface ChangeSlugInput extends ContentTarget {
  slug: string;
}

/** 書き換えたあとのコンテンツを覚え、一覧を取り直す */
export function storeContent(
  queryClient: QueryClient,
  collectionName: string,
  content: ContentDetail,
) {
  queryClient.setQueryData(
    contentQueryOptions(collectionName, content.id).queryKey,
    content,
  );
  // 書き換えは済んでいるので、一覧の取り直しは待たない
  void refetchLatest(queryClient, contentListKey(collectionName));
}

/** コンテンツを非公開にし、一覧を取り直す */
export function useUnpublishContent() {
  const queryClient = useQueryClient();
  return useMutation({
    // 読み込み直すと、保存していない入力が消えるので、ダイアログで案内する（ADR 0030）
    meta: { keepPageOnUnauthenticated: true },
    mutationFn: ({ collectionName, id, version }: UnpublishContentInput) =>
      parseResponse(
        adminApi.api.collections[":collection"].contents[":id"].unpublish.$post(
          {
            param: { collection: collectionName, id },
            json: { version },
          },
        ),
      ),
    onSuccess: (content, { collectionName }) =>
      storeContent(queryClient, collectionName, content),
  });
}

/** コンテンツのスラッグを変え、一覧を取り直す */
export function useChangeSlug() {
  const queryClient = useQueryClient();
  return useMutation({
    // 読み込み直すと、保存していない入力が消えるので、ダイアログで案内する（ADR 0030）
    meta: { keepPageOnUnauthenticated: true },
    mutationFn: ({ collectionName, id, slug }: ChangeSlugInput) =>
      parseResponse(
        adminApi.api.collections[":collection"].contents[":id"].slug.$patch({
          param: { collection: collectionName, id },
          json: { slug },
        }),
      ),
    onSuccess: (content, { collectionName }) =>
      storeContent(queryClient, collectionName, content),
  });
}

/** コンテンツを完全に削除し、一覧から外す */
export function useDeleteContent() {
  const queryClient = useQueryClient();
  return useMutation({
    // 読み込み直すと、保存していない入力が消えるので、ダイアログで案内する（ADR 0030）
    meta: { keepPageOnUnauthenticated: true },
    mutationFn: async ({ collectionName, id }: DeleteContentInput) => {
      await adminApi.api.collections[":collection"].contents[":id"].$delete({
        param: { collection: collectionName, id },
      });
    },
    onSuccess: (_, { collectionName }) => {
      const queryKey = contentListKey(collectionName);
      // 一覧に戻ったときに、取り直しが終わるまで消したものが見えないように、覚えている一覧は捨てる。
      // 1 件のほうは、一覧に移るまで開いている編集の画面が見ているので、捨てない
      queryClient.removeQueries({ queryKey, type: "inactive" });
      void refetchLatest(queryClient, queryKey);
    },
  });
}
