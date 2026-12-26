import { describe, expect, it } from "vitest";
import { ApiError, NetworkError } from "./api-error";
import { errorMessage } from "./error-message";

describe("errorMessage", () => {
  it("API の code から文言を決める", () => {
    expect(errorMessage(new ApiError(409, "version_conflict", "x"))).toBe(
      "ほかの人が先に更新しました。読み込み直して、変更を入れ直してください。",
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
