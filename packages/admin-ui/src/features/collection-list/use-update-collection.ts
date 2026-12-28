import type { CollectionUpdate } from "@kiji/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import { collectionsQueryOptions } from "@/data/collections";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { ApiError } from "@/shared/lib/api-error";
import { untilOffline } from "@/shared/lib/until-offline";

export interface UpdateCollectionInput {
  /** 今の名前（変える前の名前） */
  name: string;
  changes: CollectionUpdate;
}

/** 一覧の内容が古かったことを表す失敗。ほかの人が更新した・名前を変えた・消した */
const STALE_CODES: ReadonlySet<string | undefined> = new Set([
  "version_conflict",
  "not_found",
]);

/** コレクションの表示名と名前を変え、一覧に反映する */
export function useUpdateCollection() {
  const queryClient = useQueryClient();
  const { queryKey } = collectionsQueryOptions();
  return useMutation({
    mutationFn: async ({ name, changes }: UpdateCollectionInput) => {
      const {
        fields: _fields,
        retiredFieldIds: _retiredFieldIds,
        ...summary
      } = await parseResponse(
        adminApi.api.collections[":collection"].$patch({
          param: { collection: name },
          json: changes,
        }),
      );
      return summary;
    },
    onSuccess: async (updated) => {
      // 取り直しを待つ間に続けて編集しても、古い名前や版を送らないように、保存した内容を先に一覧に入れる。
      // 進んでいる取得は古い内容で上書きしうるので、止めておく
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (collections) =>
        collections?.map((collection) =>
          collection.id === updated.id ? updated : collection,
        ),
      );
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: async (error) => {
      // 失敗を見せる前に取り直しを終えておき、ダイアログを開き直したときに最新の内容から始められるようにする。
      // オフラインになったら待たないので、古い版から始まることもあるが、保存しても API が断る
      if (error instanceof ApiError && STALE_CODES.has(error.code)) {
        await untilOffline(queryClient.invalidateQueries({ queryKey }));
      }
    },
  });
}
