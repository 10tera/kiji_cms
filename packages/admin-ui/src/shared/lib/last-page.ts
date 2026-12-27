/** 一覧の最後のページの番号。1 件もなければ 1 */
export function lastPageOf({
  totalCount,
  limit,
}: {
  totalCount: number;
  /** 1 ページの件数 */
  limit: number;
}): number {
  return Math.max(1, Math.ceil(totalCount / limit));
}
