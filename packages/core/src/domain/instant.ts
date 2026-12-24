// 日時の文字列の形（ADR 0014）。DB の日時の列も、記事の「日時」のフィールドの値（ADR 0018）も、この形で持つ。
// UTC の ISO 8601 で、ミリ秒を 3 桁・末尾を `Z` に固定する（例: `2026-12-24T01:02:03.004Z`）。
// 形を固定すると、文字列の大小と日時の前後が一致するので、SQL の比較・並べ替え・CHECK 制約で文字列のまま扱える。
// そのため、形の違う SQLite の `datetime('now')`（`2026-12-24 01:02:03`）などと比べてはいけない。

const INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

/** `Temporal.Instant` を、保存する形の文字列にする。ミリ秒より細かい部分は切り捨てる */
export function formatInstant(instant: Temporal.Instant): string {
  const text = instant.toString({
    fractionalSecondDigits: 3,
    roundingMode: "trunc",
  });
  // 0 年より前と 9999 年より後は、年が 4 桁に収まらず（`+010000-...`）、文字列の大小と日時の前後が食い違う
  if (!INSTANT_PATTERN.test(text)) {
    throw new RangeError(
      `保存する形にできない日時（年は 0000〜9999 に限る）: ${text}`,
    );
  }
  return text;
}

/** 保存する形の文字列なら `Temporal.Instant` を、そうでなければ null を返す。解析を 1 回で済ませるために分けてある */
function tryParseInstant(text: string): Temporal.Instant | null {
  if (!INSTANT_PATTERN.test(text)) {
    return null;
  }
  try {
    const instant = Temporal.Instant.from(text);
    // うるう秒（`23:59:60`）は Temporal が `59` 秒に丸めて受け付けるので、戻した文字列と比べて弾く
    return formatInstant(instant) === text ? instant : null;
  } catch {
    return null;
  }
}

/** 保存する形の文字列か。形が合っていて、実際にある日時（2 月 30 日などでない）のときだけ true */
export function isInstantText(text: string): boolean {
  return tryParseInstant(text) !== null;
}

/**
 * 保存する形の文字列を `Temporal.Instant` にする。形が違えば RangeError を投げる。
 * DB から読んだ値は書くときにこの形にそろえているので、違っていれば想定外（データが壊れている）として扱う
 */
export function parseInstant(text: string): Temporal.Instant {
  const instant = tryParseInstant(text);
  if (instant === null) {
    throw new RangeError(`保存する形の日時ではない: ${text}`);
  }
  return instant;
}
