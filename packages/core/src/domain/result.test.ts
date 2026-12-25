import { describe, expect, it } from "vitest";
import { err, ok, type Result } from "./result";

function parsePositive(n: number): Result<number, { code: "not_positive" }> {
  return n > 0 ? ok(n) : err({ code: "not_positive" });
}

describe("Result", () => {
  it("ok は値を持つ成功を作る", () => {
    expect(ok(1)).toEqual({ ok: true, value: 1 });
  });

  it("err は失敗の中身を持つ失敗を作る", () => {
    expect(err({ code: "not_found" })).toEqual({
      ok: false,
      error: { code: "not_found" },
    });
  });

  it("ok を見て成功と失敗に絞り込める", () => {
    const success = parsePositive(2);
    const failure = parsePositive(-1);

    expect(success.ok && success.value).toBe(2);
    expect(!failure.ok && failure.error.code).toBe("not_positive");
  });
});
