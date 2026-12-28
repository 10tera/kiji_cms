import type { CollectionUpdate } from "@kiji/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { parseResponse } from "hono/client";
import {
  collectionQueryOptions,
  collectionsQueryOptions,
} from "@/data/collections";
import { adminApi } from "@/shared/infrastructure/admin-api";
import { ApiError } from "@/shared/lib/api-error";
import { untilOffline } from "@/shared/lib/until-offline";

export interface SaveFieldsInput extends Pick<
  CollectionUpdate,
  "id" | "version"
> {
  /** コレクションの今の名前 */
  name: string;
  /** フィールド定義の全体。送ったもので置き換わる */
  fields: NonNullable<CollectionUpdate["fields"]>;
}

/** 画面の内容が古かったことを表す失敗。ほかの人が更新した・コレクションの名前を変えた・消した */
const STALE_CODES: ReadonlySet<string | undefined> = new Set([
  "version_conflict",
  "not_found",
]);

/** コレクションのフィールド定義を保存し、画面に反映する */
export function useSaveFields() {
  const queryClient = useQueryClient();
  // フィールド定義のキーは一覧のキーから始まるので、一覧のキーで両方を指せる
  const { queryKey: listKey } = collectionsQueryOptions();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: listKey });
  return useMutation({
    mutationFn: ({ name, id, version, fields }: SaveFieldsInput) =>
      parseResponse(
        adminApi.api.collections[":collection"].$patch({
          param: { collection: name },
          json: { id, version, fields },
        }),
      ),
    onSuccess: async (updated, { name }) => {
      // 取り直しを待つ間に続けて変えても、古い定義や版を送らないように、保存した内容を先に入れる。
      // 進んでいる取得は古い内容で上書きしうるので、止めておく
      await queryClient.cancelQueries({ queryKey: listKey });
      queryClient.setQueryData(collectionQueryOptions(name).queryKey, updated);
      const {
        fields: _fields,
        retiredFieldIds: _retiredFieldIds,
        ...summary
      } = updated;
      queryClient.setQueryData(listKey, (collections) =>
        collections?.map((collection) =>
          collection.id === summary.id ? summary : collection,
        ),
      );
      void invalidate();
    },
    onError: async (error) => {
      // 失敗を見せる前に取り直しを終えておき、ダイアログを開き直したときに最新の内容から始められるようにする。
      // オフラインになったら待たないので、古い版から始まることもあるが、保存しても API が断る
      if (error instanceof ApiError && STALE_CODES.has(error.code)) {
        await untilOffline(invalidate());
      }
    },
  });
}
