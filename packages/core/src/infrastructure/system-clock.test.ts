import { describe, expect, it } from "vitest";
import { systemClock } from "./system-clock";

describe("systemClock", () => {
  it("呼び出した時点の時刻を Temporal.Instant で返す", () => {
    const before = Temporal.Now.instant();
    const now = systemClock.now();
    const after = Temporal.Now.instant();

    expect(now).toBeInstanceOf(Temporal.Instant);
    expect(Temporal.Instant.compare(before, now)).toBeLessThanOrEqual(0);
    expect(Temporal.Instant.compare(now, after)).toBeLessThanOrEqual(0);
  });
});
