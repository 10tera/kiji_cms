import { fieldDescriptionSchema, labelSchema } from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";

type Field = CollectionDetail["fields"][number];

/** 編集の欄の値 */
export interface FieldEdit {
  label: string;
  description: string;
}

/**
 * `id` のフィールドの表示名と説明文を変えた、新しいフィールド定義の一覧を作る。API は一覧を丸ごと置き換えるので、ほかの
 * フィールドと並びはそのまま入れる。何も変わっていなければ undefined を返す
 */
export function editField(
  fields: readonly Field[],
  id: string,
  edit: FieldEdit,
): Field[] | undefined {
  // 前後の空白を取る変換を通してから比べる（空白を足しただけなら、変わっていないとみなす）
  const label = v.parse(labelSchema, edit.label);
  const description = v.parse(fieldDescriptionSchema, edit.description);
  const changed = fields.some(
    (field) =>
      field.id === id &&
      (field.label !== label || field.description !== description),
  );
  return changed
    ? fields.map((field) =>
        field.id === id ? { ...field, label, description } : field,
      )
    : undefined;
}
