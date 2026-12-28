import { describe, expect, it } from "vitest";
import { ApiError, NetworkError } from "./api-error";
import { errorMessage } from "./error-message";
import { ImageFileError } from "./image-file-error";
import { UnsupportedTimeZoneError } from "./time-zone-error";

describe("errorMessage", () => {
  it("API の code から文言を決める", () => {
    expect(errorMessage(new ApiError(409, "version_conflict", "x"))).toBe(
      "ほかの人が先に更新しました。読み込み直して、変更を入れ直してください。",
    );
  });

  it.each([
    ["file_too_large", 413, "ファイルが大きすぎます。"],
    ["unsupported_media_type", 415, "この種類のファイルは"],
    ["length_required", 411, "ファイルの大きさが伝わらず"],
  ])("アップロードの %s は、専用の文言にする", (code, status, expected) => {
    expect(errorMessage(new ApiError(status, code, "x"))).toContain(expected);
  });

  it("送る前に見つけた画像の問題も、文言にする", () => {
    expect(errorMessage(new ImageFileError("unreadableImage"))).toContain(
      "画像を読み取れなかったため、送りませんでした。",
    );
  });

  it("ブラウザが知らないタイムゾーンは、ブラウザを新しくするよう伝える", () => {
    expect(errorMessage(new UnsupportedTimeZoneError("Mars/Olympus"))).toBe(
      "このブラウザは、CMS のタイムゾーンに対応していません。ブラウザを新しくしてから、もう一度開いてください。",
    );
  });

  it("表にない code はステータスから決める", () => {
    expect(errorMessage(new ApiError(403, "unknown_code", "x"))).toBe(
      "この操作をする権限がありません。",
    );
  });

  it("code のないエラー（本文が読めなかった）もステータスから決める", () => {
    expect(errorMessage(new ApiError(404, undefined, "x"))).toBe(
      "見つかりませんでした。削除された可能性があります。",
    );
  });

  it("Object の継承したキー（toString など）を code として受け取っても、表に当てない", () => {
    expect(errorMessage(new ApiError(500, "toString", "x"))).toBe(
      "問題が起きました。時間をおいてやり直してください。",
    );
  });

  it("通信の失敗（NetworkError）は、通信できなかったと伝える", () => {
    expect(
      errorMessage(new NetworkError(new TypeError("Failed to fetch"))),
    ).toBe("通信できませんでした。ネットワークの状態を確かめてください。");
  });

  it("包まれていない TypeError（プログラムの不具合）は、通信の失敗と伝えない", () => {
    expect(
      errorMessage(new TypeError("Cannot read properties of undefined")),
    ).toBe("問題が起きました。時間をおいてやり直してください。");
  });

  it("それ以外のエラーは一般的な文言にする", () => {
    expect(errorMessage(new Error("boom"))).toBe(
      "問題が起きました。時間をおいてやり直してください。",
    );
    expect(errorMessage("boom")).toBe(
      "問題が起きました。時間をおいてやり直してください。",
    );
  });
});
