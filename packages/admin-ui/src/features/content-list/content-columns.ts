import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import { titleField } from "./content-title";
import { messages } from "./messages";

type Field = CollectionDetail["fields"][number];
type ColumnField = Extract<
  Field,
  { type: "text" | "number" | "date" | "select" | "boolean" }
>;

/** 表示する列を選んでいないときに出す、フィールドの列の数（ADR 0029） */
const DEFAULT_FIELD_COLUMNS = 2;

/** フィールドの列の ID。フィールドの ID は自由に付けられるので、ほかの列（`slug` など）と重ならないようにする */
export const fieldColumnId = (fieldId: string) => `field:${fieldId}`;

/**
 * 一覧の列にできるフィールド。見出しに使うものは除く。テキストエリアは一覧の API が値を省く。日時はタイムゾーンの設定の
 * 読み取りが、画像はメディアの表示ができてから足す（ADR 0029）
 */
export function columnFields(fields: readonly Field[]): ColumnField[] {
  const title = titleField(fields);
  return fields.filter(
    (field): field is ColumnField =>
      field !== title &&
      field.type !== "textarea" &&
      field.type !== "datetime" &&
      field.type !== "image",
  );
}

/** 列の ID ごとの、表示するか */
export type ColumnVisibility = Record<string, boolean>;

/**
 * 今の定義での、列ごとの表示するか。選んだもの（`chosen`）がなければ、フィールドの列は定義の順に 2 つまで出す。
 * 選んだあとで増えたフィールドは、選んだ表示を変えないように出さない
 */
export function columnVisibility(
  fields: readonly Field[],
  chosen: Readonly<ColumnVisibility> | undefined,
): ColumnVisibility {
  return {
    slug: chosen?.slug ?? true,
    status: chosen?.status ?? true,
    ...Object.fromEntries(
      columnFields(fields).map(({ id }, index) => {
        const columnId = fieldColumnId(id);
        return [
          columnId,
          chosen ? (chosen[columnId] ?? false) : index < DEFAULT_FIELD_COLUMNS,
        ];
      }),
    ),
  };
}

/** フィールドの列に出す値。見出しと同じく、下書きがあれば下書きのほうを見る。値がなければ空文字 */
export function fieldCellText(
  field: ColumnField,
  { draft, published }: Pick<ContentDetail, "draft" | "published">,
): string {
  const value = (draft ?? published)?.[field.id];
  if (field.type === "boolean") {
    // 必須の真偽値に値がなければ、公開 API と同じく既定値とみなす（ADR 0027）
    const checked =
      typeof value === "boolean"
        ? value
        : field.required
          ? field.default
          : undefined;
    const { on, off } = messagesFor(messages);
    return checked === undefined ? "" : checked ? on : off;
  }
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : "";
}

/** 当てはまるものがないときの文言 */
export function emptyMessage(
  totalCount: number,
  statusLabel: string | undefined,
): string {
  const text = messagesFor(messages);
  if (totalCount > 0) {
    return text.emptyPage;
  }
  return statusLabel === undefined
    ? text.empty
    : formatMessage(text.emptyStatus, { status: statusLabel });
}
