/** ログに残す例外 1 つ */
export interface ErrorLogEntry {
  readonly name: string;
  readonly message: string;
  readonly stack: string | undefined;
}

// 原因が何重にもなっていても、ログを大きくしすぎない
const MAX_ENTRIES = 10;

/**
 * 予想できない障害の例外を、ログに残す形にする（ADR 0031 の論点 2）。先頭が例外そのもので、続けて、その原因
 * （`cause` と、`AggregateError` の `errors`）を並べる。
 *
 * 下書きの本文やメールアドレスを残さないように、SQL に渡した値は除く。例外が持つほかの項目と、`Error` でない原因も、
 * 何が入っているか分からないので残さない
 */
export function toErrorLog(error: unknown): ErrorLogEntry[] {
  // 見つけた順に足しながら回る。Set なので、原因が循環していても、同じものが 2 か所にあっても 1 回だけになる
  const found = new Set<Error>();
  const add = (value: unknown) => {
    if (value instanceof Error && found.size < MAX_ENTRIES) {
      found.add(value);
    }
  };
  add(error);
  for (const current of found) {
    add(current.cause);
    if (current instanceof AggregateError) {
      current.errors.forEach(add);
    }
  }
  return [...found].map(toEntry);
}

function toEntry(error: Error): ErrorLogEntry {
  const { name, stack } = error;
  const message = safeMessage(error);
  if (message === error.message) {
    return { name, message, stack };
  }
  // スタックの先頭にも元のメッセージが入っている。見つからなければ、値が残っていないと言い切れないのでスタックごと除く
  const start = stack?.indexOf(error.message) ?? -1;
  return {
    name,
    message,
    stack:
      stack === undefined || start === -1
        ? undefined
        : stack.slice(0, start) +
          message +
          stack.slice(start + error.message.length),
  };
}

/** Drizzle のエラーは、メッセージに SQL と一緒に渡した値（`params`）を含むので、SQL だけにする。core は Drizzle に依存しないので、形で見分ける */
function safeMessage(error: Error): string {
  if (!("params" in error)) {
    return error.message;
  }
  return "query" in error && typeof error.query === "string"
    ? `Failed query: ${error.query}`
    : "Failed query";
}
