import { Temporal as PolyfillTemporal } from "temporal-polyfill";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  repeatedTimes,
  toInstantText,
  toLocalDateTime,
} from "./local-date-time";

const newYork = "America/New_York";
const once = (local: string) => ({ local, occurrence: null });

afterEach(() => {
  vi.unstubAllGlobals();
});

// Temporal のないブラウザ（iOS Safari）では polyfill で動くので、両方で同じ結果になることを確かめる
describe.each([
  ["ネイティブ", globalThis.Temporal],
  ["polyfill", PolyfillTemporal],
])("%s の Temporal", (_, temporal) => {
  beforeEach(() => {
    vi.stubGlobal("Temporal", temporal);
  });

  it("タイムゾーンの時刻と UTC を行き来する", () => {
    const local = once("2026-12-24T12:00");
    expect(toLocalDateTime("2026-12-24T03:00:00.000Z", "Asia/Tokyo")).toEqual(
      local,
    );
    expect(toInstantText(local, "Asia/Tokyo")).toEqual({
      instant: "2026-12-24T03:00:00.000Z",
    });
  });

  it("秒とミリ秒は、欄に出さずに切り捨てる", () => {
    expect(
      toLocalDateTime("2026-12-24T03:00:59.999Z", "Asia/Tokyo").local,
    ).toBe("2026-12-24T12:00");
  });

  it("夏時間が始まって存在しない時刻は、日時に直せない", () => {
    expect(toInstantText(once("2026-03-08T02:30"), newYork)).toEqual({
      problem: "missing",
    });
    expect(repeatedTimes("2026-03-08T02:30", newYork)).toEqual([]);
    // 前後の時刻は直せる
    expect(toInstantText(once("2026-03-08T01:59"), newYork)).toEqual({
      instant: "2026-03-08T06:59:00.000Z",
    });
    expect(toInstantText(once("2026-03-08T03:00"), newYork)).toEqual({
      instant: "2026-03-08T07:00:00.000Z",
    });
  });

  it("夏時間が終わって 2 回ある時刻は、選んだほうにする。選んでいなければ直せない", () => {
    const local = "2026-11-01T01:30";
    expect(repeatedTimes(local, newYork)).toEqual([
      { occurrence: "earlier", offset: "-04:00" },
      { occurrence: "later", offset: "-05:00" },
    ]);
    expect(toInstantText(once(local), newYork)).toEqual({
      problem: "notChosen",
    });
    for (const [occurrence, instant] of [
      ["earlier", "2026-11-01T05:30:00.000Z"],
      ["later", "2026-11-01T06:30:00.000Z"],
    ] as const) {
      expect(toInstantText({ local, occurrence }, newYork)).toEqual({
        instant,
      });
      // 保存してあるものを開くと、保存したほうが選ばれている
      expect(toLocalDateTime(instant, newYork)).toEqual({ local, occurrence });
    }
  });

  it.each(["", "2026-11-01T00:59", "2026-11-01T02:00"])(
    "2 回ない時刻（%j）には、選ぶものがない",
    (local) => {
      expect(repeatedTimes(local, newYork)).toEqual([]);
    },
  );

  it("UTC にすると年が 4 桁に収まらない日時は、直せない", () => {
    expect(toInstantText(once("9999-12-31T23:59"), newYork)).toEqual({
      problem: "outOfRange",
    });
  });
});
