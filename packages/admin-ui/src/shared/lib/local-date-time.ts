import { formatInstant, parseInstant } from "@kiji/core";

// 日時の入力欄の値（CMS のタイムゾーンの、分までの日時）と、保存する UTC の日時の間の変換（ADR 0018・0032）

/** 時計が戻って 2 回ある時刻の、1 回目（earlier）か 2 回目（later）か。Temporal の `disambiguation` と同じ名前 */
export type Occurrence = "earlier" | "later";

export interface LocalDateTime {
  /** `2026-12-24T12:00` の形。空なら空文字 */
  local: string;
  /** 2 回ある時刻のどちらか。選んでいないときと、2 回ない時刻では null */
  occurrence: Occurrence | null;
}

/** 欄の値が同じか */
export const isSameLocalDateTime = (
  a: LocalDateTime,
  b: LocalDateTime,
): boolean => a.local === b.local && a.occurrence === b.occurrence;

/** 日時に直せない理由。`missing` は時計が進んで存在しない時刻、`outOfRange` は保存できる年の外 */
export type LocalDateTimeProblem = "missing" | "notChosen" | "outOfRange";

/** その時刻に当たる日時。ふつうは 2 つとも同じで、2 回ある時刻なら違い、存在しない時刻なら空になる */
function candidates(local: string, timeZone: string) {
  const plain = Temporal.PlainDateTime.from(local);
  return (["earlier", "later"] as const)
    .map((occurrence) => ({
      occurrence,
      zoned: plain.toZonedDateTime(timeZone, { disambiguation: occurrence }),
    }))
    .filter(({ zoned }) => zoned.toPlainDateTime().equals(plain));
}

/** 2 回ある時刻なら、選べる 2 つを UTC との差（`-04:00`）と一緒に返す。そうでなければ空 */
export function repeatedTimes(
  local: string,
  timeZone: string,
): { occurrence: Occurrence; offset: string }[] {
  const times = local === "" ? [] : candidates(local, timeZone);
  return new Set(times.map(({ zoned }) => zoned.epochMilliseconds)).size > 1
    ? times.map(({ occurrence, zoned }) => ({
        occurrence,
        offset: zoned.offset,
      }))
    : [];
}

/** 保存してある日時を、欄の値にする。秒より細かい部分は欄に出さない */
export function toLocalDateTime(
  instant: string,
  timeZone: string,
): LocalDateTime {
  const zoned = parseInstant(instant).toZonedDateTimeISO(timeZone);
  const local = zoned.toPlainDateTime().toString({ smallestUnit: "minute" });
  const saved = repeatedTimes(local, timeZone).find(
    ({ offset }) => offset === zoned.offset,
  );
  return { local, occurrence: saved?.occurrence ?? null };
}

/** 空でない欄の値を、保存する形の UTC の日時にする */
export function toInstantText(
  { local, occurrence }: LocalDateTime,
  timeZone: string,
): { instant: string } | { problem: LocalDateTimeProblem } {
  const times = candidates(local, timeZone);
  const [first] = times;
  if (!first) {
    return { problem: "missing" };
  }
  const chosen =
    repeatedTimes(local, timeZone).length === 0
      ? first
      : times.find((time) => time.occurrence === occurrence);
  if (!chosen) {
    return { problem: "notChosen" };
  }
  try {
    return { instant: formatInstant(chosen.zoned.toInstant()) };
  } catch {
    // 9999 年の終わりなどは、UTC にすると年が 4 桁に収まらないことがある
    return { problem: "outOfRange" };
  }
}
