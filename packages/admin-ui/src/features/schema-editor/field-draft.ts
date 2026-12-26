import {
  type Field,
  fieldDescriptionSchema,
  fieldIdSchema,
  fieldSchema,
  type FieldType,
  labelSchema,
} from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";
import { fieldValidator } from "@/shared/lib/field-validator";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import { messages } from "./messages";

// フィールドを追加する欄の値と、そこからフィールド定義を作る計算。規則は API と同じ core のスキーマのもので、
// ここでは欄の文字列を値に直すことと、どの欄に何を出すかだけを決める

/** 追加の欄の値。種類を切り替えても入力を失わないように、すべての種類の設定を持つ */
export interface FieldDraft {
  type: FieldType;
  id: string;
  label: string;
  description: string;
  /** テキスト・テキストエリア */
  maxLength: string;
  /** 数値 */
  min: string;
  max: string;
  integer: boolean;
  /** セレクトの選択肢。1 行に 1 つ */
  options: string;
  /** 真偽値の既定値 */
  default: boolean;
}

export const emptyFieldDraft: FieldDraft = {
  type: "text",
  id: "",
  label: "",
  description: "",
  maxLength: "",
  min: "",
  max: "",
  integer: false,
  options: "",
  default: false,
};

type DraftErrors = Partial<Record<keyof FieldDraft, string>>;

/**
 * 数の欄の文字列を数にする。空なら undefined（設定なし）、数として読めなければ NaN、
 * 大きすぎて別の整数に丸められるなら無限大（入力と違う値を黙って保存しない）。
 * 日本語の入力のまま打った全角の数字とマイナスも受け付ける
 */
function parseNumber(text: string): number | undefined {
  const normalized = text
    .normalize("NFKC")
    // 変換の候補に出るマイナス（U+2212）は、NFKC では半角にならない
    .replace("\u2212", "-")
    .trim();
  if (normalized === "") {
    return undefined;
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return Number.NaN;
  }
  const value = Number(normalized);
  return Math.abs(value) > Number.MAX_SAFE_INTEGER
    ? Number.POSITIVE_INFINITY
    : value;
}

/** 選択肢の欄を 1 行ずつに分ける。前後の空白と空の行は捨てる */
function parseOptions(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

/** 欄の値を、`fieldSchema` に渡す形にする。選んでいる種類の設定だけを入れる */
function toFieldInput(draft: FieldDraft): v.InferInput<typeof fieldSchema> {
  const { type } = draft;
  const common = {
    id: draft.id,
    label: draft.label,
    description: draft.description,
    // 必須で足すには既定値が要る（ADR 0011 の論点 5）。その仕組みができるまでは任意だけにする
    required: false,
  };
  switch (type) {
    case "text":
    case "textarea":
      return { ...common, type, maxLength: parseNumber(draft.maxLength) };
    case "number":
      return {
        ...common,
        type,
        min: parseNumber(draft.min),
        max: parseNumber(draft.max),
        integer: draft.integer,
      };
    case "select":
      return { ...common, type, options: parseOptions(draft.options) };
    case "boolean":
      return { ...common, type, default: draft.default };
    // 日付・日時・画像には、種類ごとの設定がない
    default:
      return { ...common, type };
  }
}

/** 欄の値からフィールド定義を作る。`fieldDraftErrors` が誤りを返さなかった値を渡す */
export function buildField(draft: FieldDraft): Field {
  return v.parse(fieldSchema, toFieldInput(draft));
}

/** 欄ごとの誤りの文言。なければ undefined。`collection` は、同じ ID と、前に消した ID を見つけるために使う */
export function fieldDraftErrors(
  draft: FieldDraft,
  collection: Pick<CollectionDetail, "fields" | "retiredFieldIds">,
): DraftErrors | undefined {
  const errors: DraftErrors = {
    id: idError(draft.id, collection),
    label: fieldValidator(labelSchema)({ value: draft.label }),
    description: fieldValidator(fieldDescriptionSchema)({
      value: draft.description,
    }),
    ...settingErrors(draft),
  };
  return Object.values(errors).some((error) => error !== undefined)
    ? errors
    : undefined;
}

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
function settingErrors(draft: FieldDraft): DraftErrors {
  const text = messagesFor(messages).add;
  switch (draft.type) {
    case "text":
    case "textarea": {
      const maxLength = parseNumber(draft.maxLength);
      return maxLength === undefined ||
        (Number.isInteger(maxLength) && maxLength >= 1)
        ? {}
        : { maxLength: text.maxLengthInvalid };
    }
    case "number":
      return rangeErrors(draft);
    case "select":
      return { options: optionsError(parseOptions(draft.options)) };
    default:
      return {};
  }
}

function rangeErrors(draft: FieldDraft): DraftErrors {
  const text = messagesFor(messages).add;
  const min = parseNumber(draft.min);
  const max = parseNumber(draft.max);
  const boundError = (bound: number | undefined) =>
    Number.isNaN(bound)
      ? text.numberInvalid
      : bound === Number.POSITIVE_INFINITY
        ? text.numberTooLarge
        : draft.integer && bound !== undefined && !Number.isInteger(bound)
          ? text.integerInvalid
          : undefined;
  return {
    min: boundError(min),
    max:
      boundError(max) ??
      (min !== undefined && max !== undefined && min > max
        ? text.rangeInvalid
        : undefined),
  };
}

function optionsError(options: string[]): string | undefined {
  const text = messagesFor(messages).add;
  // ほかの項目の誤りが混ざらないように、選択肢だけが問題になる値で確かめる
  const result = v.safeParse(fieldSchema, {
    type: "select",
    id: "x",
    label: "x",
    required: false,
    options,
  });
  if (result.success) {
    return undefined;
  }
  const [issue] = result.issues;
  switch (issue.type) {
    case "min_length":
      return text.optionsRequired;
    case "check":
      return text.optionsDuplicated;
    default:
      // 上限は、選択肢の数（path は options だけ）と、1 つの長さ（path に位置が付く）の 2 つ
      return formatMessage(
        issue.path?.length === 1 ? text.optionsTooMany : text.optionTooLong,
        { max: String(issue.requirement) },
      );
  }
}
