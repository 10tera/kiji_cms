import { type ContentData, storedContentDataSchema } from "@kiji/core";
import * as v from "valibot";

/** DB から読んだ中身を検証する。壊れているのは予想できない障害なので例外にし、検証していない値をサービスに渡さない（ADR 0013） */
export function parseStoredContentData(
  data: unknown,
  { id, locale }: { id: string; locale: string },
): ContentData {
  const parsed = v.safeParse(storedContentDataSchema, data);
  if (!parsed.success) {
    throw new Error(`コンテンツの中身が壊れています: ${id}（${locale}）`, {
      cause: v.flatten(parsed.issues),
    });
  }
  return parsed.output;
}
