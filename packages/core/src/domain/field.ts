import * as v from "valibot";
import { isPublishableValue } from "./content-data";

// フィールド定義（ADR 0011 の論点 3、ADR 0018 の論点 4）。コレクションの `fields` に配列で保存し、並び順は配列の順。
// JSON の形（種類の識別子・設定のキー名）は、ADR の表から実装の細部として決めた（ADR 0015 で項目の細部は実装に任されている）。
// 管理 API の入力の検証と、リポジトリが DB から読んだ値の検証の両方で使う（ADR 0013）

/** フィールドの種類。作ったあとは変えられない（ADR 0011 の論点 2） */
export const fieldTypes = [
  "text",
  "textarea",
  "number",
  "date",
  "datetime",
  "select",
  "boolean",
  "image",
] as const;
export type FieldType = (typeof fieldTypes)[number];

/**
 * フィールドの ID に使えない名前。公開 API の 1 件の応答で、フィールドと同じ階層に並ぶシステムの項目（ADR 0016 の論点 2）。
 * `locale` は、ロケールを指定して取得したときに応答に入れる（ADR 0018）。応答にシステムの項目を足したら、ここにも足す
 */
export const reservedFieldIds: readonly string[] = [
  "id",
  "slug",
  "locale",
  "createdAt",
  "updatedAt",
  "publishedAt",
  "revisedAt",
];

// フィールドの ID はコンテンツの JSON のキーで、公開 API の応答ではサイトのコードが `post.title` のように使う。
// JavaScript のプロパティとしてそのまま書けるように、英字で始まり、英字・数字・`_` だけにする（システムの項目に合わせて camelCase を許す）
const FIELD_ID_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

// 長さの上限は ADR にはなく、実装の細部として決めた
const MAX_FIELD_ID_LENGTH = 64;
const MAX_LABEL_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_SELECT_OPTIONS = 100;
const MAX_SELECT_OPTION_LENGTH = 100;

// Object.prototype のプロパティ名（constructor・toString など）。フィールドの ID はコンテンツの JSON のキーなので、
// これを許すと `data[field.id]` が値のない記事でもプロトタイプの関数を返し、「値がある」と取り違えやすい。
// フィールドの ID はあとから変えられない（ADR 0011 の論点 2）ので、規則を後から厳しくできないため、最初から弾く
const objectPrototypeKeys: ReadonlySet<string> = new Set(
  Object.getOwnPropertyNames(Object.prototype),
);

/** フィールドの ID（`title` など）の検証 */
export const fieldIdSchema = v.pipe(
  v.string(),
  v.maxLength(MAX_FIELD_ID_LENGTH),
  v.regex(FIELD_ID_PATTERN),
  v.check((id) => !reservedFieldIds.includes(id), "This field ID is reserved."),
  v.check(
    (id) => !objectPrototypeKeys.has(id),
    "This field ID cannot be used.",
  ),
);

/** 画面に出す名前（コレクションの表示名にも使う）。空白だけの名前は、画面で見分けられないので許さない */
export const labelSchema = v.pipe(
  v.string(),
  v.trim(),
  v.nonEmpty(),
  v.maxLength(MAX_LABEL_LENGTH),
);

/** 入力欄の下に出す説明文 */
export const fieldDescriptionSchema = v.pipe(
  v.string(),
  v.trim(),
  v.maxLength(MAX_DESCRIPTION_LENGTH),
);

// すべての種類に共通の項目（ADR 0011 の論点 3）
const commonEntries = {
  id: fieldIdSchema,
  label: labelSchema,
  required: v.boolean(),
  /** なければ空文字 */
  description: v.optional(fieldDescriptionSchema, ""),
};

/** 文字数の上限。1 以上の整数。なければ上限なし */
const maxLengthSchema = v.optional(
  v.pipe(v.number(), v.integer(), v.minValue(1)),
);

/**
 * 文字列で持つ種類の既定値。必須のときだけ持てる（ADR 0033）。値がない記事では、公開 API がこの値を返す。
 * 条件を満たすかは、設定がそろってから `fieldSchema` で確かめる
 */
const textDefaultSchema = v.optional(v.string());

const textFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("text"),
  maxLength: maxLengthSchema,
  default: textDefaultSchema,
});

const textareaFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("textarea"),
  maxLength: maxLengthSchema,
  default: textDefaultSchema,
});

const finiteNumber = v.pipe(v.number(), v.finite());

const numberFieldSchema = v.pipe(
  v.strictObject({
    ...commonEntries,
    type: v.literal("number"),
    min: v.optional(finiteNumber),
    max: v.optional(finiteNumber),
    /** 整数だけにするか */
    integer: v.optional(v.boolean(), false),
    default: v.optional(finiteNumber),
  }),
  v.check(
    ({ min, max }) => min === undefined || max === undefined || min <= max,
    "min must not be greater than max.",
  ),
  // 整数だけにするのに小数の境界を置くと、画面に設定と食い違う範囲を見せることになる
  v.check(
    ({ integer, min, max }) =>
      !integer ||
      [min, max].every(
        (bound) => bound === undefined || Number.isInteger(bound),
      ),
    "min and max must be integers when integer is true.",
  ),
);

const dateFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("date"),
  default: textDefaultSchema,
});

const datetimeFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("datetime"),
  default: textDefaultSchema,
});

const selectFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("select"),
  /**
   * 選択肢の一覧。コンテンツには選んだ文字列をそのまま保存し、公開 API でもそのまま返す（microCMS のセレクトと同じ）。
   * 同じ選択肢が 2 つあると見分けられないので、重なりを許さない
   */
  options: v.pipe(
    v.array(
      v.pipe(
        v.string(),
        v.trim(),
        v.nonEmpty(),
        v.maxLength(MAX_SELECT_OPTION_LENGTH),
      ),
    ),
    v.minLength(1),
    v.maxLength(MAX_SELECT_OPTIONS),
    v.check(
      (options) => new Set(options).size === options.length,
      "Select options must be unique.",
    ),
  ),
  default: textDefaultSchema,
});

// 既定値は必須のときだけ持ち、必ず決めてもらう。任意では受け付けない（ADR 0027）
const booleanFieldSchema = v.variant("required", [
  v.strictObject({
    ...commonEntries,
    type: v.literal("boolean"),
    required: v.literal(true),
    /** 新しいコンテンツを作ったときの値。値がない記事では、公開 API がこの値を返す（ADR 0011 の論点 5） */
    default: v.boolean(),
  }),
  v.strictObject({
    ...commonEntries,
    type: v.literal("boolean"),
    required: v.literal(false),
  }),
]);

const imageFieldSchema = v.strictObject({
  ...commonEntries,
  type: v.literal("image"),
});

const fieldVariants = v.variant("type", [
  textFieldSchema,
  textareaFieldSchema,
  numberFieldSchema,
  dateFieldSchema,
  datetimeFieldSchema,
  selectFieldSchema,
  booleanFieldSchema,
  imageFieldSchema,
]);

/** 定義に書かれた既定値。既定値を持てない種類（画像と任意の真偽値）は undefined */
const configuredDefault = (field: Field) =>
  "default" in field ? field.default : undefined;

/** フィールド定義 1 つの検証。`type` で種類を見分け、種類ごとの設定を確かめる */
export const fieldSchema = v.pipe(
  fieldVariants,
  v.forward(
    v.check(
      (field) => field.required || configuredDefault(field) === undefined,
      "Only required fields can have a default value.",
    ),
    ["default"],
  ),
  v.forward(
    v.check((field) => {
      const value = configuredDefault(field);
      return value === undefined || isPublishableValue(field, value);
    }, "The default value does not satisfy the field settings."),
    ["default"],
  ),
);

/** フィールド定義（検証を通ったもの。省略できる設定には既定値が入っている） */
export type Field = v.InferOutput<typeof fieldVariants>;

// 1 つのコレクションのフィールドの数の上限は ADR にはなく、実装の細部として決めた
export const maxFields = 100;

/**
 * コレクションのフィールド定義の一覧の検証。フィールドの ID はコンテンツの JSON のキーなので、重なりを許さない。
 * フィールドが 0 個のコレクションも作れる（作ってから足していける）
 */
export const fieldsSchema = v.pipe(
  v.array(fieldSchema),
  v.maxLength(maxFields),
  v.check(
    (fields) => new Set(fields.map((field) => field.id)).size === fields.length,
    "Field IDs must be unique.",
  ),
);

/** 前の版は、任意の真偽値にも既定値を保存していた。今の規則では受け付けないので取り除く（ADR 0027） */
function dropOptionalDefault(field: unknown): unknown {
  if (
    typeof field !== "object" ||
    field === null ||
    !("type" in field && field.type === "boolean") ||
    !("required" in field && field.required === false) ||
    !("default" in field)
  ) {
    return field;
  }
  const { default: _dropped, ...rest } = field;
  return rest;
}

/** DB から読んだフィールド定義の一覧の検証。前の版で保存した定義も読めるように、今の形に直してから確かめる */
export const storedFieldsSchema = v.pipe(
  v.array(v.pipe(v.unknown(), v.transform(dropOptionalDefault))),
  fieldsSchema,
);
