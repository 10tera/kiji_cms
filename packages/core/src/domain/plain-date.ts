// 記事の「日付」のフィールドの値の形（ADR 0018）。タイムゾーンを持たない日付の文字列（例: `2026-12-24`）で保存し、
// 公開 API でもそのまま返す。UTC の日時にして保存すると、サイトがそこから日付を取り出したときに前後の日にずれるため
// （東京の 12 月 24 日 0 時は UTC では 12 月 23 日）。時刻を持つ「日時」のフィールドは instant.ts の形で持つ。
// 年を 4 桁に固定するので、文字列の大小と日付の前後が一致し、SQL の比較・並べ替えで文字列のまま扱える。

const PLAIN_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** `Temporal.PlainDate` を、保存する形の文字列にする。ISO 8601 以外の暦（和暦など）の日付は、ISO 8601 の暦に直して書く */
export function formatPlainDate(date: Temporal.PlainDate): string {
  const text = date.withCalendar("iso8601").toString({ calendarName: "never" });
  // 0 年より前と 9999 年より後は、年が 4 桁に収まらず（`+010000-...`）、文字列の大小と日付の前後が食い違う
  if (!PLAIN_DATE_PATTERN.test(text)) {
    throw new RangeError(
      `保存する形にできない日付（年は 0000〜9999 に限る）: ${text}`,
    );
  }
  return text;
}

/** 保存する形の文字列なら `Temporal.PlainDate` を、そうでなければ null を返す。解析を 1 回で済ませるために分けてある */
function tryParsePlainDate(text: string): Temporal.PlainDate | null {
  if (!PLAIN_DATE_PATTERN.test(text)) {
    return null;
  }
  try {
    // 文字列の解析では、ない日付（2 月 30 日など）は `overflow` の指定によらず RangeError になる
    // （`overflow: "constrain"` で丸められるのは `{ year, month, day }` を渡したときだけ）
    return Temporal.PlainDate.from(text);
  } catch {
    return null;
  }
}

/** 保存する形の文字列か。形が合っていて、実際にある日付（2 月 30 日などでない）のときだけ true */
export function isPlainDateText(text: string): boolean {
  return tryParsePlainDate(text) !== null;
}

/**
 * 保存する形の文字列を `Temporal.PlainDate` にする。形が違えば RangeError を投げる。
 * DB から読んだ値は書くときにこの形にそろえているので、違っていれば想定外（データが壊れている）として扱う
 */
export function parsePlainDate(text: string): Temporal.PlainDate {
  const date = tryParsePlainDate(text);
  if (date === null) {
    throw new RangeError(`保存する形の日付ではない: ${text}`);
  }
  return date;
}
