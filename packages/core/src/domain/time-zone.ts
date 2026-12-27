import * as v from "valibot";

/**
 * CMS のタイムゾーン（`Asia/Tokyo` など。ADR 0018・0032）。IANA のタイムゾーン名に限る。
 * 正規の形にそろっているかは見ない。どの名前を正規とするかが実行環境で違い（`Asia/Kolkata` と `Asia/Calcutta`）、
 * サーバーで通ったものがブラウザで通らないことがあるため
 */
export const timeZoneSchema = v.pipe(
  v.string(),
  v.check(isTimeZoneName, "Invalid time zone."),
);

function isTimeZoneName(text: string): boolean {
  // `+09:00` のようなオフセットは Intl も Temporal も受け付けるが、夏時間を扱えないので使わせない
  if (/^[+-]/.test(text)) {
    return false;
  }
  try {
    // 日時の変換に使う Temporal でも通ることを確かめる。Intl だけだと `JST` などの略称が、Temporal だけだと
    // `2020-01-01T00:00[Asia/Tokyo]` のような日時の文字列が通ってしまう
    Intl.DateTimeFormat("en", { timeZone: text });
    Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(text);
    return true;
  } catch {
    // 知らない名前は RangeError になる
    return false;
  }
}
