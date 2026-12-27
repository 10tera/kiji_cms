import * as v from "valibot";

/**
 * DB から読んだ値が壊れているときの例外を作る。原因には、壊れている場所（スキーマが
 * 項目ごとに確かめるときだけ分かる）・合わなかった規則・届いた値の型だけを入れる。Valibot の文言は届いた値を含むことがあり、ログに下書きの中身が残ってしまうため（ADR 0031）
 */
export function storedValueError(
  message: string,
  issues: readonly v.BaseIssue<unknown>[],
): Error {
  const details = issues.map(
    (issue) =>
      `${v.getDotPath(issue) ?? "(全体)"}: ${issue.type}（${typeof issue.input}）`,
  );
  return new Error(message, { cause: new Error(details.join(", ")) });
}
