import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";

/** 見出しに使うフィールド。最初の「テキスト」のもの。なければ undefined */
export function titleField(
  fields: readonly CollectionDetail["fields"][number][],
) {
  return fields.find(({ type }) => type === "text");
}

/**
 * 一覧でコンテンツを見分けるための見出し。最初の「テキスト」のフィールドの値を使う。下書きがあれば、下書きのほうを見る。
 * フィールドがないか、値が空なら null
 */
export function contentTitle(
  fields: CollectionDetail["fields"],
  { draft, published }: Pick<ContentDetail, "draft" | "published">,
): string | null {
  const field = titleField(fields);
  const value = field && (draft ?? published)?.[field.id];
  return typeof value === "string" ? value : null;
}
