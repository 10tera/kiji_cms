import { newCollectionSchema } from "@kiji/core";
import { fieldValidator } from "@/shared/lib/field-validator";
import { messagesFor } from "@/shared/lib/i18n";
import { messages } from "./messages";

// 表示名と名前の欄の検証。規則は API と同じ core のものを使う（作成と編集で同じ規則になる）

export const validateLabel = fieldValidator(newCollectionSchema.entries.label);

export function validateName(input: { value: string }): string | undefined {
  const text = messagesFor(messages).fields;
  return fieldValidator(newCollectionSchema.entries.name, {
    regex: text.namePattern,
    // 名前の規則のうち、check を使うのは予約語だけ
    check: text.nameReserved,
  })(input);
}
