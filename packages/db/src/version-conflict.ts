// 楽観ロックのトリガー（migrations/0001_add_version_triggers.sql）が投げたエラーかを見分ける（ADR 0014）。
// リポジトリは保存の batch でこのエラーを受けたら、例外のまま投げずに「競合」の戻り値（version_conflict）に変える。

/** トリガーの `RAISE(ABORT, 'version_conflict')` のメッセージ。マイグレーションの SQL と同じ文字列にする */
const VERSION_CONFLICT = /\bversion_conflict\b/;

// cause が循環していても止まるように、たどる深さに上限を置く
const MAX_CAUSE_DEPTH = 10;

/**
 * 楽観ロックの競合で失敗したエラーなら true を返す。Drizzle はドライバーのエラーを `cause` に包んで投げ、
 * D1 と libSQL でメッセージの前後に付く文字列も違うので、`cause` をたどってメッセージに `version_conflict` があるかで見分ける。
 * D1 と libSQL の実際のエラーで見分けられることは、制約のテスト（constraint-suite.ts）で両方について確かめる
 */
export function isVersionConflictError(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth++) {
    if (!(current instanceof Error)) return false;
    if (VERSION_CONFLICT.test(current.message)) return true;
    current = current.cause;
  }
  return false;
}
