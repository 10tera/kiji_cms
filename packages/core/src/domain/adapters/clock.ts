/**
 * 現在時刻。テストで時刻を固定できるように、`Temporal.Now` を直接呼ばずにこれを通す（ADR 0005・0007）。
 */
export interface Clock {
  now(): Temporal.Instant;
}
