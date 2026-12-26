import { type CollectionUpdate, collectionUpdateSchema } from "@kiji/core";
import * as v from "valibot";
import type { CollectionSummary } from "@/data/collections";

/**
 * 編集の欄の値から、API に送る変更を作る。変えたものだけを、対象の ID と一緒に入れ、何も変わっていなければ undefined を返す。
 * 版は、編集を始めたときのものを使う（そのあとでほかの人が更新していれば、API が `version_conflict` を返す）
 */
export function collectionChanges(
  original: Pick<CollectionSummary, "id" | "label" | "name" | "version">,
  value: { label: string; name: string },
): CollectionUpdate | undefined {
  // 前後の空白を取るなどの変換を通してから比べる（空白を足しただけなら、変わっていないとみなす）
  const { id, version, label, name } = v.parse(collectionUpdateSchema, {
    id: original.id,
    version: original.version,
    ...value,
  });
  const changes = {
    ...(label !== original.label && { label }),
    ...(name !== original.name && { name }),
  };
  return Object.keys(changes).length === 0
    ? undefined
    : { id, version, ...changes };
}
