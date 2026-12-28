import type { CollectionDetail } from "@/data/collections";

type Field = CollectionDetail["fields"][number];

/**
 * 同じ ID のフィールドを `edited` に置き換えた、新しいフィールド定義の一覧を作る。API は一覧を丸ごと置き換えるので、ほかの
 * フィールドと並びはそのまま入れる。何も変わっていなければ undefined を返す
 */
export function editField(
  fields: readonly Field[],
  edited: Field,
): Field[] | undefined {
  const changed = fields.some(
    (field) => field.id === edited.id && !isSameField(field, edited),
  );
  return changed
    ? fields.map((field) => (field.id === edited.id ? edited : field))
    : undefined;
}

/** 設定がすべて同じか。省いた設定と、undefined を入れた設定は同じとみなす */
function isSameField(a: Field, b: Field): boolean {
  const before = new Map<string, unknown>(Object.entries(a));
  const after = new Map<string, unknown>(Object.entries(b));
  return [...new Set([...before.keys(), ...after.keys()])].every(
    (key) => JSON.stringify(before.get(key)) === JSON.stringify(after.get(key)),
  );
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
