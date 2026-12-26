import { fieldDescriptionSchema, labelSchema } from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";
import { parseOptions } from "./select-options";

type Field = CollectionDetail["fields"][number];

/** 編集の欄の値 */
export interface FieldEdit {
  label: string;
  description: string;
  /** セレクトに足す選択肢。1 行に 1 つ。ほかの種類では使わない */
  newOptions: string;
}

/**
 * `id` のフィールドの表示名と説明文を変え、セレクトなら選択肢を最後に足した、新しいフィールド定義の一覧を作る。API は一覧を丸ごと置き換えるので、ほかの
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
  const newOptions = parseOptions(edit.newOptions);
  const changed = fields.some(
    (field) =>
      field.id === id &&
      (field.label !== label ||
        field.description !== description ||
        (field.type === "select" && newOptions.length > 0)),
  );
  if (!changed) {
    return undefined;
  }
  return fields.map((field) => {
    if (field.id !== id) {
      return field;
    }
    return field.type === "select"
      ? {
          ...field,
          label,
          description,
          options: [...field.options, ...newOptions],
        }
      : { ...field, label, description };
  });
}

/** `id` のフィールドを除いた、新しいフィールド定義の一覧を作る。もうなければ undefined を返す */
export function removeField(
  fields: readonly Field[],
  id: string,
): Field[] | undefined {
  const rest = fields.filter((field) => field.id !== id);
  return rest.length === fields.length ? undefined : rest;
}

/** 並べ替えで動かす向き */
export type MoveDirection = "up" | "down";

/** `id` のフィールドを 1 つ上か下に動かした、新しいフィールド定義の一覧を作る。動かせなければ undefined を返す */
export function moveField(
  fields: readonly Field[],
  id: string,
  direction: MoveDirection,
): Field[] | undefined {
  const from = fields.findIndex((field) => field.id === id);
  const to = direction === "up" ? from - 1 : from + 1;
  const field = fields[from];
  if (!field || to < 0 || to >= fields.length) {
    return undefined;
  }
  const others = fields.filter((other) => other !== field);
  return [...others.slice(0, to), field, ...others.slice(to)];
}
