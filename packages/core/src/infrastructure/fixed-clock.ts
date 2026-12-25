import type { Clock } from "../domain/adapters";

/**
 * いつも同じ時刻を返す `Clock`。API のリクエスト単位のテストで、保存日時や公開日時を決まった値にするために使う（ADR 0019）
 */
export function fixedClock(instant: Temporal.Instant): Clock {
  return { now: () => instant };
}
