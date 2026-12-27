import { collectionNameSchema, contentStatuses } from "@kiji/core";
import { notFound } from "@tanstack/react-router";
import * as v from "valibot";

/**
 * コンテンツの一覧の絞り込みとページ番号。作成と編集の画面の URL にも同じものを持たせ、一覧の元の位置に戻れるようにする
 * （再読み込みやログインのし直しをはさんでも残る）
 */
export const contentListSearchSchema = v.object({
  // URL を手で書き換えて壊れていても、画面を出せるように 1 ページ目・絞り込みなしにする
  page: v.optional(
    v.fallback(v.pipe(v.number(), v.integer(), v.minValue(1)), 1),
  ),
  status: v.fallback(v.optional(v.picklist(contentStatuses)), undefined),
});

// URL の値は管理 API のパスに入る。`/` や `?` を含む値を渡すと別のパスを呼んでしまうので、ルートの beforeLoad で先に弾く

/** コレクションの名前の形でなければ、「ページが見つかりません」にする */
export function requireCollectionName(name: string) {
  if (!v.is(collectionNameSchema, name)) {
    throw notFound();
  }
}

/** コンテンツの内部の ID（UUID）の形でなければ、「ページが見つかりません」にする */
export function requireContentId(id: string) {
  if (!v.is(v.pipe(v.string(), v.uuid()), id)) {
    throw notFound();
  }
}
