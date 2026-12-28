import * as v from "valibot";
import { collectionNameSchema } from "./collection-name";
import { type Field, fieldsSchema, labelSchema } from "./field";
import type { SchemaChangeCheck } from "./schema-change";

/** コレクションの形式（ADR 0010）。作ったあとは変えられない（ADR 0011） */
export const collectionKinds = ["list", "object"] as const;
export type CollectionKind = (typeof collectionKinds)[number];

/** コレクション 1 つ（ADR 0011）。フィールド定義は検証を通ったものだけを持つ（リポジトリが読むときに検証する。ADR 0013） */
export interface Collection {
  /** UUID v7（ADR 0014）。作ったときに振り、変えない */
  readonly id: string;
  /** URL に使う名前（`blogs` など）。変えられるが、重ならない */
  readonly name: string;
  /** 画面に出す表示名 */
  readonly label: string;
  readonly kind: CollectionKind;
  /** フィールド定義。並び順は配列の順 */
  readonly fields: readonly Field[];
  /** 消したフィールドの ID。記事に残った古い値が復活しないように、同じ ID のフィールドは足せない（ADR 0011 の論点 2・5） */
  readonly retiredFieldIds: readonly string[];
  /** 楽観ロック用の版。作ったときは 1 で、更新のたびに 1 ずつ増える（ADR 0014） */
  readonly version: number;
  readonly createdAt: Temporal.Instant;
  readonly updatedAt: Temporal.Instant;
}

/** コレクションの更新で変えられるもの。形式（`kind`）は作ったあと変えられないので、型の上でも渡せない（ADR 0011） */
export interface CollectionChanges {
  readonly name: string;
  readonly label: string;
  readonly fields: readonly Field[];
  readonly retiredFieldIds: readonly string[];
  /** この更新でフィールドを消すか。消すなら、今の定義にないフィールドの画像の使用箇所を一緒に消す（ADR 0026） */
  readonly deletesFields: boolean;
  /** 公開中の記事が満たすかを確かめる、新しい条件。条件が増えない変更では省く（ADR 0033） */
  readonly check?: SchemaChangeCheck | undefined;
  readonly updatedAt: Temporal.Instant;
}

/**
 * コレクションを作るときの入力の検証。管理 API のリクエストと、管理画面のフォームで同じものを使う（ADR 0013）。
 * フィールド定義は省けず、フィールドなしで作るときは空の配列を送る
 */
export const newCollectionSchema = v.strictObject({
  name: collectionNameSchema,
  label: labelSchema,
  kind: v.picklist(collectionKinds),
  fields: fieldsSchema,
});

/** コレクションを作るときの入力（検証を通ったもの） */
export type NewCollection = v.InferOutput<typeof newCollectionSchema>;

// 更新と削除の対象と、コンテンツを作る先は URL の名前で引くが、名前は付け替えられるので、画面を開いている間に別のコレクションを指すことがある。
// 版は 1 から始まり、別のコレクションと一致しうるので、見ていたコレクションの内部の ID も送らせて確かめる
export const targetIdSchema = v.pipe(v.string(), v.uuid());

/** コレクションを削除するときの入力の検証。`id` は見ていたコレクションの内部の ID */
export const collectionDeletionSchema = v.strictObject({ id: targetIdSchema });

/** コレクションを削除するときの入力（検証を通ったもの） */
export type CollectionDeletion = v.InferOutput<typeof collectionDeletionSchema>;

/**
 * コレクションを更新するときの入力の検証（ADR 0015）。`id` は見ていたコレクションの内部の ID、`version` は読んだときの版。ほかは変えるものだけを送り、
 * 省いたものは変わらない。`fields` は一部だけを送れず、送ったもので全体を置き換える（並べ替えと削除もこれで表す）。
 * 形式（`kind`）は作ったあと変えられないので、知らない項目として受け付けない（ADR 0011）
 */
export const collectionUpdateSchema = v.strictObject({
  id: targetIdSchema,
  version: v.pipe(v.number(), v.integer(), v.minValue(1)),
  name: v.optional(collectionNameSchema),
  label: v.optional(labelSchema),
  fields: v.optional(fieldsSchema),
});

/** コレクションを更新するときの入力（検証を通ったもの） */
export type CollectionUpdate = v.InferOutput<typeof collectionUpdateSchema>;

/**
 * 今と同じ ID なのに種類が違うフィールドの、`next` の中での位置を返す。種類は作ったあと変えられない（ADR 0011 の論点 2）。
 * ID を変えることは「消して足す」のと見分けられず、新しい ID なら足せるので、ここでは扱わない
 */
export function findFieldTypeChanges(
  current: readonly Field[],
  next: readonly Field[],
): number[] {
  const currentTypes = new Map(current.map(({ id, type }) => [id, type]));
  return next.flatMap(({ id, type }, index) => {
    const currentType = currentTypes.get(id);
    return currentType !== undefined && currentType !== type ? [index] : [];
  });
}

/** 前に消したフィールドの ID を使っているフィールドの、`next` の中での位置を返す */
export function findRetiredFieldIds(
  retiredFieldIds: readonly string[],
  next: readonly Field[],
): number[] {
  return next.flatMap(({ id }, index) =>
    retiredFieldIds.includes(id) ? [index] : [],
  );
}

/** フィールド定義を `next` に置き換えると消えるフィールドの ID */
export function findDeletedFieldIds(
  current: readonly Field[],
  next: readonly Field[],
): string[] {
  const nextIds = new Set(next.map(({ id }) => id));
  return current.map(({ id }) => id).filter((id) => !nextIds.has(id));
}
