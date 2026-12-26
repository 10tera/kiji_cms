/**
 * 予想できる失敗を返す戻り値（ADR 0013 の論点 3）。入力が不正、見つからない、楽観ロックの競合などは `err` で返し、
 * DB につながらないなどの予想できない障害は例外のまま投げる（API で 500 になる）。
 * サービスが返しうる失敗を `E` に出すことで、API のルートで HTTP の応答に変えるときの扱い忘れを型チェックで見つける。
 */
export type Result<T, E> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

/**
 * サービスが `err` で返す失敗の形。`code` は API の応答の `code` にそのまま使うので、ADR 0015 の表の文字列にする。
 * `details` は応答の `details` になる（使用中のメディアの使用箇所、フィールドごとの理由など）。
 * 公開用のサービスの失敗の `details` はそのまま外に出るので、下書きの中身や内部の ID を入れない。
 * 型引数に既定値を置かないのは、`code` が `string` に広がると、API の側で `code` ごとの扱い忘れを型で見つけられなくなるため
 */
export interface ServiceError<C extends string> {
  readonly code: C;
  readonly details?: object;
}
