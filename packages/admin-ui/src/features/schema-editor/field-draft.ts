import {
  type Field,
  fieldDescriptionSchema,
  fieldIdSchema,
  fieldSchema,
  type FieldType,
  isPlainDateText,
  labelSchema,
} from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";
import { fieldValidator } from "@/shared/lib/field-validator";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import {
  isSameLocalDateTime,
  type LocalDateTime,
  toInstantText,
  toLocalDateTime,
} from "@/shared/lib/local-date-time";
import { messages as sharedMessages } from "@/shared/lib/messages";
import { parseNumber } from "@/shared/lib/parse-number";
import { messages } from "./messages";
import { optionsError, parseOptions } from "./select-options";

// フィールドを追加・編集する欄の値と、そこからフィールド定義を作る計算。規則は API と同じ core のスキーマのもので、
// ここでは欄の文字列を値に直すことと、どの欄に何を出すかだけを決める

/** 追加と編集の欄の値。種類や必須を切り替えても入力を失わないように、すべての種類の設定を持つ（既定値だけは、種類を変えたら捨てる。AddFieldDialog） */
export interface FieldDraft {
  type: FieldType;
  id: string;
  label: string;
  description: string;
  required: boolean;
  /** 既定値。なければ空文字。真偽値は `true` か `false`。必須でなければ使わない（ADR 0033） */
  default: string;
  /**
   * 日時の既定値。触っていなければ null で、元の既定値のまま使う（タイムゾーンが読めなくても、ほかの設定を変えられる）。
   * どのタイムゾーンで入力したかも一緒に持つ
   */
  defaultDateTime: (LocalDateTime & { timeZone: string }) | null;
  /** テキスト・テキストエリア */
  maxLength: string;
  /** 数値 */
  min: string;
  max: string;
  integer: boolean;
  /** セレクトの選択肢。1 行に 1 つ */
  options: string;
}

export const emptyFieldDraft: FieldDraft = {
  type: "text",
  id: "",
  label: "",
  description: "",
  required: false,
  default: "",
  defaultDateTime: null,
  maxLength: "",
  min: "",
  max: "",
  integer: false,
  options: "",
};

type DraftErrors = Partial<Record<keyof FieldDraft, string>>;

/** 今のフィールド定義から、編集を始めるときの欄の値を作る */
export function toFieldDraft(field: Field): FieldDraft {
  const common = {
    ...emptyFieldDraft,
    type: field.type,
    id: field.id,
    label: field.label,
    description: field.description,
    required: field.required,
    default: toText("default" in field ? field.default : undefined),
  };
  switch (field.type) {
    case "text":
    case "textarea":
      return { ...common, maxLength: toText(field.maxLength) };
    case "number":
      return {
        ...common,
        min: toText(field.min),
        max: toText(field.max),
        integer: field.integer,
      };
    case "select":
      return { ...common, options: toOptionsText(field.options) };
    default:
      return common;
  }
}

const toText = (value: string | number | boolean | undefined): string =>
  value === undefined ? "" : String(value);

const toOptionsText = (options: readonly string[]) => options.join("\n");

/**
 * 欄の値を読む。触っていない値は `original` のまま使う。API から入れた大きな数や `1e-7`、前後に空の行がある選択肢などは、
 * 欄の文字列からは同じ値に戻せない
 */
function readDraft(draft: FieldDraft, original: Field | undefined) {
  const initial = original && toFieldDraft(original);
  const readNumber = (
    key: "maxLength" | "min" | "max" | "default",
    saved: unknown,
  ) =>
    typeof saved === "number" && draft[key] === initial?.[key]
      ? saved
      : parseNumber(draft[key]);
  const numbers = original?.type === "number" ? original : undefined;
  return {
    maxLength: readNumber(
      "maxLength",
      original && "maxLength" in original ? original.maxLength : undefined,
    ),
    min: readNumber("min", numbers?.min),
    max: readNumber("max", numbers?.max),
    defaultNumber: readNumber("default", numbers?.default),
    options:
      original?.type === "select" && draft.options === initial?.options
        ? original.options
        : parseOptions(draft.options, currentOptions(original)),
  };
}

/** 日時の既定値を読む。欄に出していない秒が消えないように、欄の値が変わっていなければ元のまま使う */
function readDefaultDateTime(
  { defaultDateTime: value }: FieldDraft,
  original: Field | undefined,
): ReturnType<typeof toInstantText> | { instant: string | undefined } {
  const saved = original?.type === "datetime" ? original.default : undefined;
  if (
    value === null ||
    (saved !== undefined &&
      isSameLocalDateTime(value, toLocalDateTime(saved, value.timeZone)))
  ) {
    return { instant: saved };
  }
  return value.local === ""
    ? { instant: undefined }
    : toInstantText(value, value.timeZone);
}

/** 今の定義の選択肢。セレクトでなければ空 */
export const currentOptions = (field: Field | undefined): readonly string[] =>
  field?.type === "select" ? field.options : [];

/** 欄の値を、`fieldSchema` に渡す形にする。選んでいる種類の設定だけを入れ、既定値は必須のときだけ入れる */
function toFieldInput(
  draft: FieldDraft,
  original: Field | undefined,
): v.InferInput<typeof fieldSchema> {
  const { type, required } = draft;
  const { maxLength, min, max, defaultNumber, options } = readDraft(
    draft,
    original,
  );
  const common = {
    id: draft.id,
    label: draft.label,
    description: draft.description,
  };
  // 空白だけの文字列は、値がないものとして扱われるので、既定値にできない
  const text = {
    required,
    default:
      required && draft.default.trim() !== "" ? draft.default : undefined,
  };
  switch (type) {
    case "text":
    case "textarea":
      return { ...common, ...text, type, maxLength };
    case "number":
      return {
        ...common,
        type,
        required,
        min,
        max,
        integer: draft.integer,
        default: required ? defaultNumber : undefined,
      };
    case "select":
      return { ...common, ...text, type, options };
    case "boolean":
      return required
        ? { ...common, type, required, default: draft.default === "true" }
        : { ...common, type, required };
    case "image":
      return { ...common, type, required };
    case "datetime": {
      const result = readDefaultDateTime(draft, original);
      return {
        ...common,
        type,
        required,
        // 日時に直せない入力は、欄の文字列のまま入れて、スキーマの検証で落とす
        default: !required
          ? undefined
          : "instant" in result
            ? result.instant
            : draft.defaultDateTime?.local,
      };
    }
    default:
      return { ...common, ...text, type };
  }
}

/**
 * 欄の値からフィールド定義を作る。`fieldDraftErrors` か `fieldEditErrors` が誤りを返さなかった値を渡す。
 * 編集のときは、編集する前の定義を `original` に渡す
 */
export function buildField(draft: FieldDraft, original?: Field): Field {
  return v.parse(fieldSchema, toFieldInput(draft, original));
}

/** 追加する欄ごとの誤りの文言。なければ undefined。`collection` は、同じ ID と、前に消した ID を見つけるために使う */
export function fieldDraftErrors(
  draft: FieldDraft,
  collection: Pick<CollectionDetail, "fields" | "retiredFieldIds">,
): DraftErrors | undefined {
  return withoutEmpty({
    id: idError(draft.id, collection),
    ...editableErrors(draft, undefined),
  });
}

/** 編集する欄ごとの誤りの文言。なければ undefined */
export function fieldEditErrors(
  draft: FieldDraft,
  original: Field,
): DraftErrors | undefined {
  return withoutEmpty(editableErrors(draft, original));
}

const withoutEmpty = (errors: DraftErrors): DraftErrors | undefined =>
  Object.values(errors).some((error) => error !== undefined)
    ? errors
    : undefined;

const editableErrors = (
  draft: FieldDraft,
  original: Field | undefined,
): DraftErrors => ({
  label: fieldValidator(labelSchema)({ value: draft.label }),
  description: fieldValidator(fieldDescriptionSchema)({
    value: draft.description,
  }),
  ...settingErrors(draft, original),
  default: draft.required ? defaultError(draft, original) : undefined,
  defaultDateTime:
    draft.required && draft.type === "datetime"
      ? dateTimeError(draft, original)
      : undefined,
});

function idError(
  id: string,
  {
    fields,
    retiredFieldIds,
  }: Pick<CollectionDetail, "fields" | "retiredFieldIds">,
): string | undefined {
  const text = messagesFor(messages).add;
  if (fields.some((field) => field.id === id)) {
    return text.idTaken;
  }
  if (retiredFieldIds.includes(id)) {
    return text.idRetired;
  }
  return fieldValidator(fieldIdSchema, {
    regex: text.idPattern,
    // ID の規則のうち、check を使うのは使えない名前だけ
    check: text.idReserved,
  })({ value: id });
}

/** 選んでいる種類の設定の誤り */
function settingErrors(
  draft: FieldDraft,
  original: Field | undefined,
): DraftErrors {
  const text = messagesFor(messages).add;
  const { maxLength, min, max, options } = readDraft(draft, original);
  switch (draft.type) {
    case "text":
    case "textarea":
      return maxLength === undefined ||
        (Number.isInteger(maxLength) && maxLength >= 1)
        ? {}
        : { maxLength: text.maxLengthInvalid };
    case "number":
      return {
        min: numberError(min, draft.integer, text.integerInvalid),
        max:
          numberError(max, draft.integer, text.integerInvalid) ??
          (min !== undefined && max !== undefined && min > max
            ? text.rangeInvalid
            : undefined),
      };
    case "select":
      return { options: optionsError(options) };
    default:
      return {};
  }
}

function numberError(
  value: number | undefined,
  integer: boolean,
  integerMessage: string,
): string | undefined {
  const text = messagesFor(messages).add;
  return Number.isNaN(value)
    ? text.numberInvalid
    : value === Number.POSITIVE_INFINITY
      ? text.numberTooLarge
      : integer && value !== undefined && !Number.isInteger(value)
        ? integerMessage
        : undefined;
}

/** 既定値の誤り。フィールドの条件を満たすものに限る（ADR 0033）。条件そのものの誤りは、その条件の欄に出す */
function defaultError(
  draft: FieldDraft,
  original: Field | undefined,
): string | undefined {
  const text = messagesFor(messages).required;
  const { maxLength, min, max, defaultNumber, options } = readDraft(
    draft,
    original,
  );
  switch (draft.type) {
    case "text":
    case "textarea":
      return maxLength !== undefined &&
        draft.default.trim() !== "" &&
        draft.default.length > maxLength
        ? formatMessage(messagesFor(sharedMessages).validation.maxLength, {
            max: maxLength,
          })
        : undefined;
    case "number": {
      const error = numberError(
        defaultNumber,
        draft.integer,
        text.defaultInteger,
      );
      if (error !== undefined || defaultNumber === undefined) {
        return error;
      }
      return min !== undefined && defaultNumber < min
        ? formatMessage(text.defaultMin, { min })
        : max !== undefined && defaultNumber > max
          ? formatMessage(text.defaultMax, { max })
          : undefined;
    }
    case "select":
      return draft.default !== "" && !options.includes(draft.default)
        ? text.defaultNotInOptions
        : undefined;
    // 必須の真偽値は、いつでも既定値を決めてもらう（ADR 0027 の論点 3）
    case "boolean":
      return draft.default === "" ? text.defaultNotChosen : undefined;
    case "date":
      return draft.default === "" || isPlainDateText(draft.default)
        ? undefined
        : messagesFor(sharedMessages).validation.invalid;
    default:
      return undefined;
  }
}

function dateTimeError(
  draft: FieldDraft,
  original: Field | undefined,
): string | undefined {
  const result = readDefaultDateTime(draft, original);
  if ("instant" in result) {
    return undefined;
  }
  const { dateTime, validation } = messagesFor(sharedMessages);
  return result.problem === "outOfRange"
    ? validation.invalid
    : dateTime[result.problem];
}
