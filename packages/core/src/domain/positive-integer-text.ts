import * as v from "valibot";

/** クエリの文字列で受け取る、1 以上 `max` 以下の整数 */
export const positiveIntegerText = (max: number) =>
  v.pipe(
    v.string(),
    v.regex(/^[1-9][0-9]*$/, "Must be a positive integer."),
    v.transform(Number),
    v.maxValue(max),
  );
