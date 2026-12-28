import { fieldSchema } from "@kiji/core";
import * as v from "valibot";
import { formatMessage, messagesFor } from "@/shared/lib/i18n";
import { messages } from "./messages";

// セレクトの選択肢を 1 行に 1 つ入力する欄の扱い。追加と編集のダイアログで使う

/**
 * 選択肢の欄を 1 行ずつに分ける。前後の空白と空の行は捨てる。API からは改行を含む選択肢も作れるので、`current`（今の定義の
 * 選択肢）にあるものがそのまま残っていれば、分けずに 1 つとして読む
 */
export function parseOptions(
  text: string,
  current: readonly string[] = [],
): string[] {
  const lines = toLines(text);
  const multiline = current
    .map((option) => ({ option, lines: toLines(option) }))
    .filter((known) => known.lines.length > 1);
  const options: string[] = [];
  for (let index = 0; index < lines.length;) {
    // 短いものが長いものの始まりと同じことがあるので、いちばん長く合うものを選ぶ
    let known: (typeof multiline)[number] | undefined;
    for (const candidate of multiline) {
      if (
        candidate.lines.length > (known?.lines.length ?? 0) &&
        candidate.lines.every((line, offset) => lines[index + offset] === line)
      ) {
        known = candidate;
      }
    }
    options.push(known?.option ?? lines[index] ?? "");
    index += known?.lines.length ?? 1;
  }
  return options;
}

const toLines = (text: string) =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

/** 選択肢の一覧の誤りの文言。なければ undefined */
export function optionsError(options: string[]): string | undefined {
  const text = messagesFor(messages).add;
  // ほかの項目の誤りが混ざらないように、選択肢だけが問題になる値で確かめる
  const result = v.safeParse(fieldSchema, {
    type: "select",
    id: "x",
    label: "x",
    required: false,
    options,
  });
  if (result.success) {
    return undefined;
  }
  const [issue] = result.issues;
  switch (issue.type) {
    case "min_length":
      return text.optionsRequired;
    case "check":
      return text.optionsDuplicated;
    default:
      // 上限は、選択肢の数（path は options だけ）と、1 つの長さ（path に位置が付く）の 2 つ
      return formatMessage(
        issue.path?.length === 1 ? text.optionsTooMany : text.optionTooLong,
        { max: String(issue.requirement) },
      );
  }
}
