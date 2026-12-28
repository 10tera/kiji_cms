import type { Field } from "@kiji/core";
import { messagesFor } from "@/shared/lib/i18n";
import { messages as sharedMessages } from "@/shared/lib/messages";
import type { FieldDraft } from "./field-draft";
import { messages } from "./messages";
import type { TimeZoneState } from "./time-zone";

// 既定値の欄（RequiredSettings）を送る前に確かめること。追加と編集のダイアログで使う

/** 既定値を入れる欄の名前。日時だけは値の形が違うので、欄を分けている */
export const defaultNames = [
  "default",
  "defaultDateTime",
] as const satisfies readonly (keyof FieldDraft)[];

/** 途中まで打った日付か日時があるか。空として届くので、空にしたと取り違えて保存しないようにする */
export const hasIncompleteInput = (form: HTMLFormElement): boolean =>
  [...form.querySelectorAll("input")].some(({ validity }) => validity.badInput);

/** 途中まで打った既定値の、欄ごとの誤り */
export function incompleteDefaultErrors({
  type,
}: FieldDraft): Partial<Record<keyof FieldDraft, string>> {
  return type === "datetime"
    ? { defaultDateTime: messagesFor(sharedMessages).dateTime.incomplete }
    : { default: messagesFor(messages).required.defaultIncomplete };
}

/** 日時を新しく必須にするのに、タイムゾーンを読めていないか。既定値を決める機会がないまま、既定値なしの必須にしない */
export const lacksTimeZone = (
  { type, required }: FieldDraft,
  original: Field | undefined,
  timeZone: TimeZoneState,
): boolean =>
  type === "datetime" &&
  required &&
  !original?.required &&
  timeZone.status !== "ready";
