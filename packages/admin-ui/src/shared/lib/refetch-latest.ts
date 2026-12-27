import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * 書き換えたあとに、`queryKey` で始まるものを取り直す。
 *
 * invalidateQueries だけでは、最初の読み込みの途中（まだデータがないとき）は、その読み込みが使い回される。
 * 書き換える前の内容が届いてもそのまま残るので、途中の読み込みを止めてから取り直す
 */
export async function refetchLatest(
  queryClient: QueryClient,
  queryKey: QueryKey,
) {
  await queryClient.cancelQueries({ queryKey });
  await queryClient.invalidateQueries({ queryKey });
}
