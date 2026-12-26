import * as v from "valibot";
import { formatMessage, messagesFor } from "./i18n";
import { messages } from "./messages";

// core のスキーマの文言は英語（管理 API の応答に入る開発者向けの説明）なので、画面の欄には、規則はそのまま使い、
// 文言だけを issue の種類（type）から決めて出す

type FieldSchema = v.GenericSchema<string, unknown>;

/** issue の種類（`regex`・`check` など）ごとの文言。規則の中身に触れる文言は、欄ごとにここで渡す */
type MessagesByIssueType = Readonly<Record<string, string>>;

/**
 * `core` の 1 つの欄のスキーマから、TanStack Form の欄の `validators` に渡す関数を作る。合わなければ、最初の理由の文言を返す。
 * 何も入れていなければ、どの規則に合わなくても「入力してください」にする
 */
export function fieldValidator(
  schema: FieldSchema,
  overrides: MessagesByIssueType = {},
) {
  return ({ value }: { value: string }): string | undefined => {
    const result = v.safeParse(schema, value);
    if (result.success) {
      return undefined;
    }
    const [issue] = result.issues;
    const text = messagesFor(messages).validation;
    if (value === "" || issue.type === "non_empty") {
      return text.required;
    }
    if (Object.hasOwn(overrides, issue.type)) {
      return overrides[issue.type];
    }
    if (issue.type === "max_length") {
      return formatMessage(text.maxLength, { max: String(issue.requirement) });
    }
    return text.invalid;
  };
}
