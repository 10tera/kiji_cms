import type { ServiceError } from "@kiji/core/public";
import type { Context } from "hono";
import type { ClientErrorStatusCode } from "hono/utils/http-status";

// 管理 API と公開 API で同じ形にする（ADR 0015 の論点 5、ADR 0016 の論点 6）。共有のパッケージを作るほどの量ではないので、
// api-admin と api-public に同じものを置いている（core の import の行だけが違う）。2 つが同じであることは
// scripts/check-boundaries.sh で確かめる

/** エラーの応答の本文。`code` は機械が見分ける固定の文字列、`message` は開発者向けの英語の説明 */
interface ErrorBody {
  error: {
    code: string;
    message: string;
    details: object;
  };
}

/** エラーの応答を作る。`details` は省くと空のオブジェクトになる（クライアントが毎回あるものとして読めるように） */
export function errorResponse(
  c: Context,
  status: ClientErrorStatusCode,
  code: string,
  message: string,
  details: object = {},
) {
  const body: ErrorBody = { error: { code, message, details } };
  return c.json(body, status);
}

/**
 * サービスの失敗の `code` ごとに、HTTP のステータスと `message` を決める表。サービスが返しうる `code` をすべて
 * 書かないと型エラーになるので、新しい失敗を足したときにルートでの扱い忘れが見つかる（ADR 0013 の論点 3）
 */
export type ErrorMapping<C extends string> = {
  readonly [K in C]: {
    readonly status: ClientErrorStatusCode;
    readonly message: string;
  };
};

/**
 * `code` が `string` に広がったときだけ満たせない条件。広がると表が `{ [code: string]: ... }` になり、
 * 空の表でも型が通って、実行時に表の行が見つからずに落ちるので、呼ぶ側で型エラーにする
 */
type LiteralCodes<C extends string> = string extends C
  ? { readonly "code must be a union of string literals": never }
  : unknown;

/** サービスの失敗を、表に従ってエラーの応答に変える */
export function serviceErrorResponse<C extends string>(
  c: Context,
  error: ServiceError<C> & LiteralCodes<C>,
  mapping: ErrorMapping<C>,
) {
  const { status, message } = mapping[error.code];
  return errorResponse(c, status, error.code, message, error.details);
}
