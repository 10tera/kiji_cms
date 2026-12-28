import type { SchemaChangeConflicts } from "@kiji/core";
import { type ReactNode, useId } from "react";
import { formatMessage, useMessages } from "@/shared/lib/i18n";
import { FieldError } from "@/shared/ui/field";
import { messages } from "./messages";

/** 記事の編集画面を開くリンク。`title` をリンクの文言にする */
export type RenderContentLink = (content: {
  id: string;
  title: string;
}) => ReactNode;

/** 新しい設定に合わない公開中の記事の一覧。題名から編集画面を開いて直せるようにする（ADR 0033 の論点 6） */
export function ConflictList({
  conflicts: { contents, contentCount },
  renderContentLink,
}: {
  conflicts: SchemaChangeConflicts;
  renderContentLink: RenderContentLink;
}) {
  const text = useMessages(messages).conflicts;
  const listId = useId();
  return (
    <div className="grid gap-2 text-sm">
      <FieldError>
        {formatMessage(text.message, { count: contentCount })}
      </FieldError>
      {contents.some(({ problems }) =>
        problems.some(({ reason }) => reason === "options"),
      ) && <p>{text.renameOption}</p>}
      <p id={listId} className="font-medium">
        {text.list}
      </p>
      <ul aria-labelledby={listId} className="grid list-disc gap-2 pl-5">
        {contents.map(({ id, locale, slug, title, status, problems }) => (
          <li key={`${id} ${locale}`}>
            {renderContentLink({ id, title: title ?? slug ?? text.untitled })}
            <p className="text-muted-foreground">
              {problems.map(({ reason }) => text.reasons[reason]).join("、")}
            </p>
            {status === "published_with_draft" && (
              <p className="text-muted-foreground">{text.hasDraft}</p>
            )}
          </li>
        ))}
      </ul>
      {contents.length < contentCount && (
        <p className="text-muted-foreground">
          {formatMessage(text.limited, { count: contents.length })}
        </p>
      )}
    </div>
  );
}
