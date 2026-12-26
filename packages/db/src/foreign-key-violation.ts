// 外部キーの制約の違反で失敗したエラーかを見分ける。一意制約の見分け方（unique-violation.ts）と同じく、
// Drizzle が包んだ cause をたどってメッセージを見る。D1 と libSQL の実際のエラーで見分けられることは、
// リポジトリのテスト（repository-suite.ts）で両方について確かめる

// cause が循環していても止まるように、たどる深さに上限を置く
const MAX_CAUSE_DEPTH = 10;

/** 外部キーの制約の違反なら true を返す。SQLite はどの外部キーかを教えないので、原因は呼ぶ側が調べ直す */
export function isForeignKeyViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (!(current instanceof Error)) return false;
    if (current.message.includes("FOREIGN KEY constraint failed")) return true;
    current = current.cause;
  }
  return false;
}
