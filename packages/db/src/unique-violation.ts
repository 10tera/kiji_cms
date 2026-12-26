// 一意制約の違反で失敗したエラーかを見分ける。リポジトリは、名前の重なりなどの予想できる失敗を、例外のまま投げずに
// 戻り値（name_taken など）に変える（ADR 0013）。楽観ロックの見分け方（version-conflict.ts）と同じく、
// Drizzle が包んだ cause をたどってメッセージを見る。D1 と libSQL の実際のエラーで見分けられることは、
// リポジトリのテスト（repository-suite.ts）で両方について確かめる

// cause が循環していても止まるように、たどる深さに上限を置く
const MAX_CAUSE_DEPTH = 10;

/**
 * `column`（`collections.name` のようにテーブル名を付けて書く）の一意制約の違反なら true を返す。
 * 複数の列の制約は、メッセージと同じ順に `, ` で並べて書く（`contents.collection_id, contents.slug`）。
 * SQLite のメッセージは `UNIQUE constraint failed: collections.name` の形で、D1 と libSQL ではその前後に文字列が付く
 */
export function isUniqueViolation(error: unknown, column: string): boolean {
  const expected = `UNIQUE constraint failed: ${column}`;
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (!(current instanceof Error)) return false;
    // 列名のあとは、メッセージの終わりか、D1 が付ける「: SQLITE_CONSTRAINT」のような区切りのときだけ一致とみなす。
    // 名前の先頭が同じ別の列（`name_kana`）や、複数の列の制約（「a.name, a.other」と並ぶ）の違反を取り違えないため
    const index = current.message.indexOf(expected);
    if (
      index !== -1 &&
      /^(?:$|[:\s])/.test(current.message.slice(index + expected.length))
    ) {
      return true;
    }
    current = current.cause;
  }
  return false;
}
