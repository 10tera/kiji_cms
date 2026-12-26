import type { CollectionDetail } from "@/data/collections";
import type { ContentDetail } from "@/data/contents";

/**
 * 一覧でコンテンツを見分けるための見出し。最初の「テキスト」のフィールドの値を使う。下書きがあれば、下書きのほうを見る。
 * フィールドがないか、値が空なら null
 */
export function contentTitle(
  fields: CollectionDetail["fields"],
  { draft, published }: Pick<ContentDetail, "draft" | "published">,
): string | null {
  const titleField = fields.find(({ type }) => type === "text");
  const value = titleField && (draft ?? published)?.[titleField.id];
  return typeof value === "string" ? value : null;
}
