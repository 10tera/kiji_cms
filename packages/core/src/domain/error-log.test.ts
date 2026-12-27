import { describe, expect, it } from "vitest";
import { toErrorLog } from "./error-log";

/** Drizzle の DrizzleQueryError と同じ形のエラー。本物の形は db のリポジトリのテストで確かめる */
class QueryError extends Error {
  readonly query: string;
  readonly params: unknown[];

  constructor(query: string, params: unknown[], cause?: Error) {
    super(`Failed query: ${query}\nparams: ${params.join(",")}`, { cause });
    this.query = query;
    this.params = params;
  }
}

describe("toErrorLog", () => {
  it("例外と、その原因の種類・メッセージ・スタックを順に並べる", () => {
    const cause = new RangeError("原因");
    const error = new Error("失敗", { cause });

    expect(toErrorLog(error)).toEqual([
      { name: "Error", message: "失敗", stack: error.stack },
      { name: "RangeError", message: "原因", stack: cause.stack },
    ]);
  });

  it("SQL は残し、渡した値はメッセージからもスタックからも除く", () => {
    const error = new QueryError("insert into t values (?)", [
      "下書きの本文\n    at 本文の続き",
    ]);

    const [entry] = toErrorLog(error);

    expect(entry?.message).toBe("Failed query: insert into t values (?)");
    expect(entry?.stack).toContain("Failed query: insert into t values (?)");
    expect(entry?.stack).toContain("error-log.test.ts");
    expect(JSON.stringify(entry)).not.toContain("本文");
  });

  it("スタックに元のメッセージが見つからなければ、スタックごと除く", () => {
    const error = new QueryError("select ?", ["秘密"]);
    error.stack = "書き換えられたスタック: 秘密";

    expect(toErrorLog(error)).toEqual([
      { name: "Error", message: "Failed query: select ?", stack: undefined },
    ]);
  });

  it("AggregateError の中の例外も並べる。原因と重なっていれば 1 回だけにする", () => {
    const first = new Error("登録の失敗");
    const second = new Error("後始末の失敗");
    const error = new AggregateError([first, second], "両方の失敗", {
      cause: second,
    });

    expect(toErrorLog(error).map(({ message }) => message)).toEqual([
      "両方の失敗",
      "後始末の失敗",
      "登録の失敗",
    ]);
  });

  it("Error でない原因と、例外が持つほかの項目は、値が入りうるので残さない", () => {
    const error = Object.assign(
      new Error("失敗", { cause: { received: "秘密" } }),
      { body: "秘密" },
    );

    expect(JSON.stringify(toErrorLog(error))).not.toContain("秘密");
  });

  it("原因が循環していても止まる", () => {
    const error = new Error("失敗");
    error.cause = error;

    expect(toErrorLog(error)).toHaveLength(1);
  });

  it("原因が何重にもなっていれば、10 個で打ち切る", () => {
    let error = new Error("0");
    for (let i = 1; i < 20; i++) {
      error = new Error(String(i), { cause: error });
    }

    expect(toErrorLog(error)).toHaveLength(10);
  });
});
