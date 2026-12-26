import * as v from "valibot";
import { positiveIntegerText } from "./positive-integer-text";

const MAX_PAGE = 1_000_000;
/** 一覧の 1 ページの件数の上限 */
export const MAX_LIMIT = 100;

/** 管理 API の一覧のページ分けのクエリの項目（ADR 0015 の論点 6）。省くと、1 ページ目を 20 件返す */
export const pageParamsEntries = {
  page: v.optional(positiveIntegerText(MAX_PAGE), "1"),
  limit: v.optional(positiveIntegerText(MAX_LIMIT), "20"),
};
