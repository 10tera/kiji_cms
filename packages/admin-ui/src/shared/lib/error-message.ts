import { ApiError, NetworkError } from "./api-error";

// エラーを画面の文言に変える、管理画面でただ 1 つの場所（ADR 0017 の論点 4）。API の code（ADR 0015 の表）から決め、
// 表にない code はステータスから、それもなければ一般的な文言にする。
// UI 文言は i18n の仕組みを入れるまで日本語で直接書く。仕組みを入れるときは、この表をそのまま移す

const codeMessages = {
  invalid_request: "送った内容の形が正しくありません。",
  unauthenticated:
    "ログインが切れました。ページを読み込み直してください。解決しない場合は管理者に連絡してください。",
  not_found: "見つかりませんでした。削除された可能性があります。",
  version_conflict:
    "ほかの人が先に更新しました。読み込み直して、変更を入れ直してください。",
  slug_taken: "このスラッグはすでに使われています。",
  name_taken: "この名前はすでに使われています。",
  media_in_use: "このファイルはコンテンツで使われているため、削除できません。",
  validation_failed: "入力に誤りがあります。各欄の表示を確かめてください。",
  schema_change_rejected:
    "公開中のコンテンツと合わない変更のため、保存できませんでした。",
} as const;

// API から届く code は任意の文字列なので、Map で引く（オブジェクトのまま引くと toString などの継承したキーに当たる）
const byCode: ReadonlyMap<string, string> = new Map(
  Object.entries(codeMessages),
);

const byStatus: Readonly<Record<number, string>> = {
  400: codeMessages.invalid_request,
  401: codeMessages.unauthenticated,
  // 403 の code は ADR 0015 の表にまだないので、ステータスで決める（TODO.md「バックエンドの基盤」）
  403: "この操作をする権限がありません。",
  404: codeMessages.not_found,
};

const fallback = "問題が起きました。時間をおいてやり直してください。";
const network = "通信できませんでした。ネットワークの状態を確かめてください。";

/** エラーを、画面に出す日本語の文言に変える */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return (
      (error.code === undefined ? undefined : byCode.get(error.code)) ??
      byStatus[error.status] ??
      fallback
    );
  }
  // 通信の失敗は、data/ が fetch の失敗を包んだ NetworkError だけで見分ける（TypeError はプログラムの不具合でも起きる）
  if (error instanceof NetworkError) {
    return network;
  }
  return fallback;
}
