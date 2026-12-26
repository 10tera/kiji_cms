import { collectionNameSchema } from "@kiji/core";
import { notFound } from "@tanstack/react-router";
import * as v from "valibot";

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
