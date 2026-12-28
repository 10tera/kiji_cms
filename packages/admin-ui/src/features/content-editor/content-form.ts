import {
  type ContentStage,
  createContentDataSchema,
  fieldDefault,
  type ImageValue,
  isInstantText,
} from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import {
  type LocalDateTime,
  toInstantText,
  toLocalDateTime,
} from "@/shared/lib/local-date-time";
import { messages as sharedMessages } from "@/shared/lib/messages";
import { parseNumber } from "@/shared/lib/parse-number";
import { messages } from "./messages";

// 入稿のフォームの値と、API に送る中身の間の変換。検証の規則は API と同じ core のスキーマのもので、
// ここでは issue の種類から日本語の文言を決めるだけにする

type Field = CollectionDetail["fields"][number];
type ContentData = NonNullable<ContentDetail["draft"]>;

/**
 * 入力欄の値。必須の真偽値（チェックボックス）・画像・日時のほかは文字列で持ち、数は打ったままの文字列にする。
 * 画像は、選んでいなければ null
 */
export type FormValues = Record<
  string,
  string | boolean | ImageValue | LocalDateTime | null
>;

/** 欄の値が違うか。どちらも同じ定義から作ったもので、欄の数と名前は同じ */
export function hasChanges(
  values: Readonly<FormValues>,
  saved: Readonly<FormValues>,
): boolean {
  return Object.entries(values).some(([id, value]) => {
    const image = toImage(value);
    const savedImage = toImage(saved[id]);
    if (image && savedImage) {
      return (
        image.mediaId !== savedImage.mediaId || image.alt !== savedImage.alt
      );
    }
    return isDateTime(value)
      ? !isSameDateTime(value, saved[id])
      : value !== saved[id];
  });
}

/** 画像の欄の値。画像でなければ null */
export function toImage(value: unknown): ImageValue | null {
  return typeof value === "object" &&
    value !== null &&
    "mediaId" in value &&
    typeof value.mediaId === "string" &&
    "alt" in value &&
    typeof value.alt === "string"
    ? { mediaId: value.mediaId, alt: value.alt }
    : null;
}

const isDateTime = (value: unknown): value is LocalDateTime =>
  typeof value === "object" && value !== null && "local" in value;

/** 日時の欄の値。日時の欄の値でなければ空 */
export function toDateTime(value: unknown): LocalDateTime {
  return isDateTime(value) ? value : { local: "", occurrence: null };
}

function isSameDateTime(value: LocalDateTime, saved: unknown): boolean {
  const { local, occurrence } = toDateTime(saved);
  return value.local === local && value.occurrence === occurrence;
}

/** 日時のフィールドがあるか。あれば、開く前に CMS のタイムゾーンが要る（ADR 0032） */
export const hasDateTimeField = ({
  fields,
}: Pick<CollectionDetail, "fields">): boolean =>
  fields.some(({ type }) => type === "datetime");

/** 編集を始める中身。下書きがあれば下書き、なければ公開中のもの */
export function editingData(content: ContentDetail | undefined) {
  return content && (content.draft ?? content.published);
}

/** 任意の真偽値の欄の値。値がない（未設定）なら空文字 */
const toChoice = (value: unknown): string =>
  typeof value === "boolean" ? String(value) : "";

/**
 * 入力欄の初期値。値がなければ既定値にし、既定値もなければ空文字にする。前からある記事に値がなくても、
 * 公開 API がもともと返している値と同じになる（ADR 0027・0033）
 */
export function toFormValues(
  fields: readonly Field[],
  data: ContentData | null | undefined,
  timeZone: string,
): FormValues {
  return Object.fromEntries(
    fields.map((field) => {
      const value = data?.[field.id] ?? fieldDefault(field);
      if (field.type === "boolean") {
        return [field.id, field.required ? value === true : toChoice(value)];
      }
      if (field.type === "image") {
        return [field.id, toImage(value)];
      }
      if (field.type === "datetime") {
        return [field.id, savedDateTime(value, timeZone)];
      }
      return [
        field.id,
        typeof value === "string" || typeof value === "number"
          ? String(value)
          : "",
      ];
    }),
  );
}

/** 保存してある日時の、欄での値 */
const savedDateTime = (saved: unknown, timeZone: string): LocalDateTime =>
  typeof saved === "string" && isInstantText(saved)
    ? toLocalDateTime(saved, timeZone)
    : toDateTime(null);

/** 日時の欄の値を、保存する形にする。直せなければ理由を返す */
function readDateTime(
  field: Field,
  original: ContentData | null | undefined,
  values: Readonly<FormValues>,
  timeZone: string,
): ReturnType<typeof toInstantText> | { instant: string | null } {
  const value = toDateTime(values[field.id]);
  const initial = original?.[field.id] ?? fieldDefault(field);
  // 触っていない値は直さない。欄に出していない秒が消えてしまう
  if (
    typeof initial === "string" &&
    isSameDateTime(value, savedDateTime(initial, timeZone))
  ) {
    return { instant: initial };
  }
  return value.local === ""
    ? { instant: null }
    : toInstantText(value, timeZone);
}

/**
 * API に送る中身。保存は中身の全体を置き換え、省いた項目は値が消えるので、開いた定義にない項目の値も元のまま入れる。
 * 数として読めない入力は、数でない値（NaN・無限大）のまま入れ、`findProblems` で誤りにする。
 * 日時に直せない入力も、欄の文字列のまま入れて誤りにする
 */
export function toContentData(
  fields: readonly Field[],
  original: ContentData | null | undefined,
  values: Readonly<FormValues>,
  timeZone: string,
): Record<string, unknown> {
  const numbers = fields
    .filter(({ type }) => type === "number")
    .map((field) => {
      const { id } = field;
      const value = values[id];
      const text = typeof value === "string" ? value : "";
      const initial = original?.[id] ?? fieldDefault(field);
      // 触っていない値は読み直さない。API から入れた値や既定値の、大きな数や `1e-7` は、欄の文字列からは同じ値に戻せない
      return [
        id,
        typeof initial === "number" && String(initial) === text
          ? initial
          : (parseNumber(text) ?? null),
      ] as const;
    });
  const choices = fields
    .filter((field) => field.type === "boolean" && !field.required)
    .map(({ id }) => [id, values[id] ? values[id] === "true" : null] as const);
  const dateTimes = fields
    .filter(({ type }) => type === "datetime")
    .map((field) => {
      const result = readDateTime(field, original, values, timeZone);
      return [
        field.id,
        "instant" in result
          ? result.instant
          : toDateTime(values[field.id]).local,
      ] as const;
    });
  return {
    ...original,
    ...values,
    ...Object.fromEntries([...numbers, ...choices, ...dateTimes]),
  };
}

/** 日時に直せない欄の理由。キーはフィールドの ID。年が範囲の外のものは、`findProblems` の文言で足りるので入れない */
export function findDateTimeProblems(
  fields: readonly Field[],
  original: ContentData | null | undefined,
  values: Readonly<FormValues>,
  timeZone: string,
): Record<string, string> {
  const { missingTime, notChosen } = messagesFor(messages).problems;
  return Object.fromEntries(
    fields
      .filter(({ type }) => type === "datetime")
      .flatMap((field) => {
        const result = readDateTime(field, original, values, timeZone);
        switch ("problem" in result && result.problem) {
          case "missing":
            return [[field.id, missingTime]];
          case "notChosen":
            return [[field.id, notChosen]];
          default:
            return [];
        }
      }),
  );
}

/** 保存や公開ができない理由を、API と同じ規則で調べる。下書きでは、値の形だけを確かめる。キーはフィールドの ID */
export function findProblems(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
  stage: ContentStage,
): Record<string, string> {
  const { issues } = v.safeParse(createContentDataSchema(fields, stage), data);
  const messageById = new Map<unknown, string>();
  for (const issue of issues ?? []) {
    const id = issue.path?.[0].key;
    // 同じ欄に誤りがいくつもあれば、最初のものを残す
    if (!messageById.has(id)) {
      const type = fields.find((field) => field.id === id)?.type;
      messageById.set(id, issueMessage(issue, type));
    }
  }
  return Object.fromEntries(
    fields.flatMap(({ id }) => {
      const message = messageById.get(id);
      return message === undefined ? [] : [[id, message]];
    }),
  );
}

function issueMessage(
  issue: v.BaseIssue<unknown>,
  type: Field["type"] | undefined,
): string {
  const text = messagesFor(sharedMessages).validation;
  const { problems } = messagesFor(messages);
  switch (issue.type) {
    case "non_nullable":
      return type === "image" ? problems.image : text.required;
    case "max_length":
      return formatMessage(text.maxLength, { max: String(issue.requirement) });
    case "number":
      return problems.number;
    case "finite":
      return problems.numberTooLarge;
    case "integer":
      return problems.integer;
    case "min_value":
      return formatMessage(problems.min, { min: String(issue.requirement) });
    case "max_value":
      return formatMessage(problems.max, { max: String(issue.requirement) });
    case "picklist":
      return problems.option;
    default:
      return text.invalid;
  }
}

/** 入力欄の下に出す説明。フィールドの説明文に、設定による条件を続ける */
export function fieldHint(field: Field, timeZone: string): string {
  const text = messagesFor(messages);
  return [field.description, ...conditions()].filter(Boolean).join(" ");

  function conditions(): string[] {
    switch (field.type) {
      case "text":
      case "textarea":
        return field.maxLength === undefined
          ? []
          : [formatMessage(text.maxLengthHint, { max: field.maxLength })];
      case "number": {
        const { min, max, integer } = field;
        const range =
          min !== undefined && max !== undefined
            ? formatMessage(text.rangeHint, { min, max })
            : min !== undefined
              ? formatMessage(text.minHint, { min })
              : max !== undefined
                ? formatMessage(text.maxHint, { max })
                : "";
        return [range, integer ? text.integerHint : ""];
      }
      case "datetime":
        return [formatMessage(text.timeZoneHint, { timeZone })];
      default:
        return [];
    }
  }
}

/** セレクトの欄に並べる選択肢。`saved` は保存してある値で、今の選択肢になくても、見えるように最後に足す */
export function selectOptions(
  { options }: Extract<Field, { type: "select" }>,
  saved: unknown,
): { value: string; label: string }[] {
  const text = messagesFor(messages);
  const removed =
    typeof saved === "string" && saved !== "" && !options.includes(saved)
      ? [
          {
            value: saved,
            label: formatMessage(text.removedOption, { value: saved }),
          },
        ]
      : [];
  return [
    { value: "", label: text.noSelection },
    ...options.map((option) => ({ value: option, label: option })),
    ...removed,
  ];
}

/** 任意の真偽値の欄に並べる選択肢。値がない状態にも戻せるようにする（ADR 0027 の論点 5） */
export function booleanOptions(): { value: string; label: string }[] {
  const text = messagesFor(messages);
  return [
    { value: toChoice(null), label: text.unset },
    { value: toChoice(true), label: text.on },
    { value: toChoice(false), label: text.off },
  ];
}
