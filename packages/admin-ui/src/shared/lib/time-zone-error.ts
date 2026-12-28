/** CMS のタイムゾーンを、このブラウザが知らない。同じブラウザでやり直しても結果は変わらない */
export class UnsupportedTimeZoneError extends Error {
  override readonly name = "UnsupportedTimeZoneError";

  constructor(timeZone: string) {
    super(`The time zone is not supported by this browser: ${timeZone}.`);
  }
}
