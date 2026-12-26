import * as v from "valibot";
import { collectionNameSchema } from "./collection-name";
import { type Field, fieldsSchema, labelSchema } from "./field";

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
