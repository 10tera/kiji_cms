import { describe, expect, it } from "vitest";
import { fixedClock } from "./fixed-clock";

describe("fixedClock", () => {
  it("渡した時刻を何度呼んでも返す", () => {
    const instant = Temporal.Instant.from("2026-12-24T00:00:00Z");
    const clock = fixedClock(instant);

    expect(clock.now().equals(instant)).toBe(true);
    expect(clock.now().equals(instant)).toBe(true);
  });
});
