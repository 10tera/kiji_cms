import { ApiError, NetworkError } from "./api-error";
import { messagesFor } from "./i18n";
import { ImageFileError } from "./image-file-error";
import { messages } from "./messages";
import { UnsupportedTimeZoneError } from "./time-zone-error";

// エラーを画面の文言に変える、管理画面でただ 1 つの場所（ADR 0017 の論点 4）。API の code（ADR 0015 の表）から決め、
// 表にない code はステータスから、それもなければ一般的な文言にする。文言そのものは messages.ts に置く

// validation は欄の検証の文言（field-validator.ts）、dateTime は日時の欄の文言で、API のエラーには使わない
type MessageKey = Exclude<
  keyof (typeof messages)["ja"],
  "validation" | "dateTime"
>;

// API から届く code は任意の文字列なので、Map で引く（オブジェクトのまま引くと toString などの継承したキーに当たる）
const byCode: ReadonlyMap<string, MessageKey> = new Map([
  ["invalid_request", "invalidRequest"],
  ["unauthenticated", "unauthenticated"],
  ["forbidden", "forbidden"],
  ["not_found", "notFound"],
  ["version_conflict", "versionConflict"],
  ["slug_taken", "slugTaken"],
  ["name_taken", "nameTaken"],
  ["media_in_use", "mediaInUse"],
  ["media_not_found", "mediaNotFound"],
  ["file_too_large", "fileTooLarge"],
  ["unsupported_media_type", "unsupportedMediaType"],
  ["length_required", "lengthRequired"],
  ["content_exists", "contentExists"],
  ["no_draft", "noDraft"],
  ["not_published", "notPublished"],
  ["content_too_large", "contentTooLarge"],
  ["validation_failed", "validationFailed"],
  ["schema_change_rejected", "schemaChangeRejected"],
]);

const byStatus: ReadonlyMap<number, MessageKey> = new Map([
  [400, "invalidRequest"],
  [401, "unauthenticated"],
  [403, "forbidden"],
  [404, "notFound"],
]);

/** エラーを、画面に出す文言に変える */
export function errorMessage(error: unknown): string {
  return messagesFor(messages)[messageKey(error)];
}

function messageKey(error: unknown): MessageKey {
  if (error instanceof ApiError) {
    return (
      (error.code === undefined ? undefined : byCode.get(error.code)) ??
      byStatus.get(error.status) ??
      "unknown"
    );
  }
  if (error instanceof ImageFileError) {
    return error.reason;
  }
  if (error instanceof UnsupportedTimeZoneError) {
    return "unsupportedTimeZone";
  }
  // 通信の失敗は、管理 API のクライアントが fetch の失敗を包んだ NetworkError だけで見分ける（TypeError はプログラムの不具合でも起きる）
  if (error instanceof NetworkError) {
    return "network";
  }
  return "unknown";
}
