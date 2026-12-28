import type { ContentStatus } from "./content";
import type { ContentData } from "./content-data";
import type { Field } from "./field";

// 公開中の記事と食い違うスキーマの変更を見つけるための規則（ADR 0011 の論点 5、ADR 0033）。
// 確かめるのは、この変更で新しく付く条件だけ。変えていない条件まで確かめると、並べ替えなどの関係のない変更まで断ってしまう

/** 公開中の記事が満たさない理由 */
type SchemaChangeReason =
  | "required"
  | "max_length"
  | "min"
  | "max"
  | "integer"
  | "options";

/** この変更で、1 つのフィールドに新しく付く条件。付かないものは省く */
export interface NewFieldCondition {
  readonly fieldId: string;
  /** 値が要る。既定値で補える場合は付けない */
  readonly required?: true;
  readonly maxLength?: number;
  readonly min?: number;
  readonly max?: number;
  readonly integer?: true;
  /** 残っている選択肢 */
  readonly options?: readonly string[];
}

/** 公開中の記事を確かめるのに要るもの */
export interface SchemaChangeCheck {
  /** 1 つ以上ある */
  readonly conditions: readonly NewFieldCondition[];
  /** 合わない記事を見分けるための題名に使うフィールド。変える前の定義で、最初のテキスト。なければ null */
  readonly titleFieldId: string | null;
}

/** 新しい条件を満たさない、公開中の記事（1 つのロケール） */
export interface SchemaChangeConflict {
  readonly id: string;
  readonly slug: string | null;
  readonly locale: string;
  readonly status: Exclude<ContentStatus, "draft">;
  /** 公開中の題名。なければ null */
  readonly title: string | null;
  readonly problems: readonly SchemaChangeProblem[];
}

interface SchemaChangeProblem {
  readonly fieldId: string;
  readonly reason: SchemaChangeReason;
}

/** 満たさない記事の一覧に載せる件数の上限（ADR 0033 の論点 6） */
export const MAX_LISTED_CONFLICTS = 100;

/** 満たさない記事の、更新が新しい順の先頭の `MAX_LISTED_CONFLICTS` 件と、総件数 */
export interface SchemaChangeConflicts {
  readonly contents: readonly SchemaChangeConflict[];
  readonly contentCount: number;
}

/** フィールド定義を `next` に置き換える前に、公開中の記事を確かめる必要があれば、その内容を返す。なければ undefined */
export function createSchemaChangeCheck(
  current: readonly Field[],
  next: readonly Field[],
): SchemaChangeCheck | undefined {
  const currentFields = new Map(current.map((field) => [field.id, field]));
  const conditions = next.flatMap((field) => {
    const condition = newCondition(currentFields.get(field.id), field);
    // fieldId のほかに何かあれば、新しい条件がある
    return Object.keys(condition).length > 1 ? [condition] : [];
  });
  return conditions.length > 0
    ? {
        conditions,
        titleFieldId: current.find(({ type }) => type === "text")?.id ?? null,
      }
    : undefined;
}

function newCondition(
  current: Field | undefined,
  next: Field,
): NewFieldCondition {
  return {
    fieldId: next.id,
    ...(needsValue(current, next) && { required: true }),
    // 足したフィールドには、どの記事にもまだ値がないので、値の条件は確かめない（消した ID は使い直せない）
    ...(current && newValueCondition(current, next)),
  };
}

/** 値のない公開中の記事があってはならない変更か */
function needsValue(current: Field | undefined, next: Field): boolean {
  if (!next.required) return false;
  // 任意から必須に変えるときは、既定値があっても値を求める（ADR 0033 の論点 3 の B）
  if (current && !current.required) return true;
  const lacksDefault = next.type === "image" || next.default === undefined;
  // 足すときと、既定値を外すとき。前から必須で既定値もなかったなら、新しい条件ではない
  return (
    lacksDefault &&
    (!current || (current.type !== "image" && current.default !== undefined))
  );
}

/** 厳しくなった値の条件。種類は変えられないので、違う種類どうしは比べない */
function newValueCondition(
  current: Field,
  next: Field,
): Omit<NewFieldCondition, "fieldId" | "required"> {
  if (
    (next.type === "text" && current.type === "text") ||
    (next.type === "textarea" && current.type === "textarea")
  ) {
    const { maxLength } = next;
    return maxLength !== undefined &&
      maxLength < (current.maxLength ?? Number.POSITIVE_INFINITY)
      ? { maxLength }
      : {};
  }
  if (next.type === "number" && current.type === "number") {
    const { min, max } = next;
    return {
      ...(min !== undefined &&
        min > (current.min ?? Number.NEGATIVE_INFINITY) && { min }),
      ...(max !== undefined &&
        max < (current.max ?? Number.POSITIVE_INFINITY) && { max }),
      ...(next.integer && !current.integer && { integer: true }),
    };
  }
  if (next.type === "select" && current.type === "select") {
    const { options } = next;
    return current.options.some((option) => !options.includes(option))
      ? { options }
      : {};
  }
  return {};
}

/** 公開中の中身が満たさない、新しい条件をすべて返す */
export function findSchemaChangeProblems(
  conditions: readonly NewFieldCondition[],
  published: ContentData,
): SchemaChangeProblem[] {
  return conditions.flatMap((condition) =>
    unmetReasons(condition, published[condition.fieldId] ?? null).map(
      (reason) => ({ fieldId: condition.fieldId, reason }),
    ),
  );
}

function unmetReasons(
  { required, maxLength, min, max, integer, options }: NewFieldCondition,
  value: ContentData[string],
): SchemaChangeReason[] {
  if (value === null) return required ? ["required"] : [];
  const unmet: Record<SchemaChangeReason, boolean> = {
    required: false,
    // 公開するときの検証と同じく、UTF-16 の単位で数える（content-data.ts）
    max_length:
      maxLength !== undefined &&
      typeof value === "string" &&
      value.length > maxLength,
    min: min !== undefined && typeof value === "number" && value < min,
    max: max !== undefined && typeof value === "number" && value > max,
    integer:
      integer === true && typeof value === "number" && !Number.isInteger(value),
    options:
      options !== undefined &&
      typeof value === "string" &&
      !options.includes(value),
  };
  return reasons.filter((reason) => unmet[reason]);
}

const reasons = [
  "required",
  "max_length",
  "min",
  "max",
  "integer",
  "options",
] as const satisfies readonly SchemaChangeReason[];
