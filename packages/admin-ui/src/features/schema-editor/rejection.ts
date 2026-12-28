import type { SchemaChangeConflicts } from "@kiji/core";
import * as v from "valibot";
import { ApiError } from "@/shared/lib/api-error";

// 公開中の記事と食い違って保存を断られたときの、応答の補足（ADR 0033 の論点 6）を読む

const conflictsSchema: v.GenericSchema<unknown, SchemaChangeConflicts> =
  v.object({
    contents: v.array(
      v.object({
        id: v.string(),
        slug: v.nullable(v.string()),
        locale: v.string(),
        status: v.picklist(["published", "published_with_draft"]),
        title: v.nullable(v.string()),
        problems: v.array(
          v.object({
            fieldId: v.string(),
            reason: v.picklist([
              "required",
              "max_length",
              "min",
              "max",
              "integer",
              "options",
            ]),
          }),
        ),
      }),
    ),
    contentCount: v.number(),
  });

/** 断られた理由の記事の一覧。ほかの失敗か、読めない形なら undefined */
export function rejectedConflicts(
  error: unknown,
): SchemaChangeConflicts | undefined {
  if (!(error instanceof ApiError) || error.code !== "schema_change_rejected") {
    return undefined;
  }
  const result = v.safeParse(conflictsSchema, error.details);
  return result.success ? result.output : undefined;
}
