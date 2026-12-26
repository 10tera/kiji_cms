import { createContentDataSchema, fillInitialValues } from "@kiji/core";
import * as v from "valibot";
import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import { messages as sharedMessages } from "@/shared/lib/messages";

// 入稿のフォームの値と、API に送る中身の間の変換。検証の規則は API と同じ core のスキーマのもので、
// ここでは issue の種類から日本語の文言を決めるだけにする

type Field = CollectionDetail["fields"][number];
type TextField = Extract<Field, { type: "text" | "textarea" }>;
type ContentData = NonNullable<ContentDetail["draft"]>;

/** 入力欄のある種類か。ほかの種類は、TODO.md のサブタスク 2 で足す */
export function isEditable(field: Field): field is TextField {
  return field.type === "text" || field.type === "textarea";
}

/** 編集を始める中身。下書きがあれば下書き、なければ公開中のもの */
export function editingData(content: ContentDetail | undefined) {
  return content && (content.draft ?? content.published);
}

/** 入力欄の初期値。値がなければ空文字 */
export function toFormValues(
  fields: readonly Field[],
  data: ContentData | null | undefined,
): Record<string, string> {
  return Object.fromEntries(
    fields.filter(isEditable).map(({ id }) => {
      const value = data?.[id];
      return [id, typeof value === "string" ? value : ""];
    }),
  );
}

/**
 * API に送る中身。保存は中身の全体を置き換え、省いた項目は値が消えるので、入力欄のない種類の値も元のまま入れる。
 * 新しく作るときは、必須の真偽値の既定値を入れる（ADR 0027）
 */
export function toContentData(
  fields: readonly Field[],
  original: ContentData | null | undefined,
  values: Readonly<Record<string, string>>,
): Record<string, unknown> {
  return { ...(original ?? fillInitialValues(fields, {})), ...values };
}

interface PublishProblems {
  /** 入力欄ごとの誤り。キーはフィールドの ID */
  errors: Record<string, string>;
  /** 入力欄がまだないために直せないフィールド */
  blockedBy: Field[];
}

/** 公開できない理由を、公開の API と同じ規則で調べる */
export function findPublishProblems(
  fields: readonly Field[],
  data: Readonly<Record<string, unknown>>,
): PublishProblems {
  const { issues } = v.safeParse(
    createContentDataSchema(fields, "publish"),
    data,
  );
  const messageById = new Map<unknown, string>();
  for (const issue of issues ?? []) {
    const id = issue.path?.[0].key;
    // 同じ欄に誤りがいくつもあれば、最初のものを残す
    if (!messageById.has(id)) {
      messageById.set(id, issueMessage(issue));
    }
  }
  return {
    errors: Object.fromEntries(
      fields.filter(isEditable).flatMap(({ id }) => {
        const message = messageById.get(id);
        return message === undefined ? [] : [[id, message]];
      }),
    ),
    blockedBy: fields.filter(
      (field) => !isEditable(field) && messageById.has(field.id),
    ),
  };
}

function issueMessage(issue: v.BaseIssue<unknown>): string {
  const text = messagesFor(sharedMessages).validation;
  switch (issue.type) {
    case "non_nullable":
      return text.required;
    case "max_length":
      return formatMessage(text.maxLength, { max: String(issue.requirement) });
    default:
      return text.invalid;
  }
}
