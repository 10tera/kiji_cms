// 管理 API のエラーの応答（ADR 0015 の論点 5。{ error: { code, message, details } }）を、管理画面の中で扱う形。
// 管理 API のクライアント（shared/infrastructure/admin-api.ts）は、応答が成功でなければこの ApiError を投げる。QueryClient の共通の処理（401 で読み込み直す。コンテンツの編集画面での操作は除く。ADR 0030）と、
// 画面の文言への変換（error-message.ts）は、この型だけを見る

export class ApiError extends Error {
  override readonly name = "ApiError";
  /** HTTP のステータス */
  readonly status: number;
  /** 機械が見分ける固定の文字列。エラーの本文が読めなかったときは undefined */
  readonly code: string | undefined;
  /** code ごとの補足（使用箇所、フィールドごとの理由など）。ないときは空のオブジェクト */
  readonly details: object;

  /** message は開発者向けの英語の説明（画面には出さない） */
  constructor(
    status: number,
    code: string | undefined,
    message: string,
    details: object = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/**
 * 成功しなかった応答から ApiError を作る。本文が管理 API のエラーの形でなければ（Hono の既定の 404 の本文や、
 * 手前のプロキシの HTML など）、code は undefined にしてステータスだけを持つ
 */
export async function apiErrorFrom(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined);
  if (isErrorBody(body)) {
    const { code, message, details } = body.error;
    return new ApiError(response.status, code, message, details ?? {});
  }
  return new ApiError(
    response.status,
    undefined,
    `Request failed with status ${response.status}.`,
  );
}

interface ErrorBody {
  error: { code: string; message: string; details?: object };
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (typeof body !== "object" || body === null || !("error" in body)) {
    return false;
  }
  const { error } = body;
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    "message" in error &&
    typeof error.message === "string" &&
    (!("details" in error) ||
      (typeof error.details === "object" && error.details !== null))
  );
}

/**
 * 管理 API に届かなかった（オフライン、回線が切れたなど）ことを表すエラー。fetch はこれを TypeError で知らせるが、
 * TypeError はプログラムの不具合でも起きるので、管理 API のクライアント（shared/infrastructure/admin-api.ts）が fetch の失敗だけをこの型に包む
 */
export class NetworkError extends Error {
  override readonly name = "NetworkError";

  constructor(cause: unknown) {
    super("Could not reach the admin API.", { cause });
  }
}

/** 認証が切れた（Access のセッションが切れた）ことを表すエラーか */
export function isUnauthenticated(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}
