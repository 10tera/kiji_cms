import { describe, expect, it } from "vitest";
import { formatInstant, isInstantText, parseInstant } from "./instant";

describe("formatInstant", () => {
  it("UTC・ミリ秒 3 桁・末尾 Z の形にする", () => {
    const instant = Temporal.Instant.from("2026-12-24T10:02:03.004+09:00");
    expect(formatInstant(instant)).toBe("2026-12-24T01:02:03.004Z");
  });

  it("ミリ秒が 0 でも 3 桁で書く", () => {
    const instant = Temporal.Instant.from("2026-12-24T01:02:03Z");
    expect(formatInstant(instant)).toBe("2026-12-24T01:02:03.000Z");
  });

  it("ミリ秒より細かい部分は四捨五入せずに切り捨てる", () => {
    const instant = Temporal.Instant.from("2026-12-24T01:02:03.999999999Z");
    expect(formatInstant(instant)).toBe("2026-12-24T01:02:03.999Z");
  });

  it("0000 年と 9999 年は 4 桁で書ける", () => {
    expect(formatInstant(Temporal.Instant.from("0000-01-01T00:00:00Z"))).toBe(
      "0000-01-01T00:00:00.000Z",
    );
    expect(
      formatInstant(Temporal.Instant.from("9999-12-31T23:59:59.999Z")),
    ).toBe("9999-12-31T23:59:59.999Z");
  });

  it("年が 4 桁に収まらない日時は RangeError にする", () => {
    expect(() =>
      formatInstant(Temporal.Instant.from("+010000-01-01T00:00:00Z")),
    ).toThrow(RangeError);
    expect(() =>
      formatInstant(Temporal.Instant.from("-000001-01-01T00:00:00Z")),
    ).toThrow(RangeError);
  });

  it("文字列の大小が日時の前後と一致する", () => {
    // 日時の順に並べてある。桁の繰り上がり（ミリ秒・秒・日・年）と、ミリ秒が 0 のときを含める
    const ascending = [
      "1999-12-31T23:59:59.999Z",
      "2026-12-24T01:02:03Z",
      "2026-12-24T01:02:03.004Z",
      "2026-12-24T01:02:03.010Z",
      "2026-12-24T01:02:04Z",
      "2026-12-25T00:00:00Z",
      "2027-01-01T00:00:00Z",
    ].map((text) => Temporal.Instant.from(text));
    for (let i = 1; i < ascending.length; i++) {
      const [earlier, later] = [ascending[i - 1], ascending[i]];
      if (!earlier || !later) throw new Error("unreachable");
      expect(Temporal.Instant.compare(earlier, later)).toBe(-1);
      expect(formatInstant(earlier) < formatInstant(later)).toBe(true);
    }
  });
});

describe("isInstantText", () => {
  it.each([
    "2026-12-24T01:02:03.004Z",
    "2024-02-29T00:00:00.000Z",
    "0000-01-01T00:00:00.000Z",
  ])("%s は保存する形", (text) => {
    expect(isInstantText(text)).toBe(true);
  });

  it.each([
    ["ミリ秒がない", "2026-12-24T01:02:03Z"],
    ["ミリ秒が 6 桁", "2026-12-24T01:02:03.004000Z"],
    ["末尾が Z でない", "2026-12-24T10:02:03.004+09:00"],
    ["小文字の z", "2026-12-24T01:02:03.004z"],
    [
      "日付と時刻の区切りが空白（SQLite の datetime の形）",
      "2026-12-24 01:02:03.004Z",
    ],
    ["日付だけ", "2026-12-24"],
    ["ない日付", "2026-02-30T00:00:00.000Z"],
    ["うるう年でない年の 2 月 29 日", "2026-02-29T00:00:00.000Z"],
    ["ない時刻", "2026-12-24T24:00:00.000Z"],
    ["うるう秒", "2026-12-31T23:59:60.000Z"],
    ["前後に空白", " 2026-12-24T01:02:03.004Z"],
    ["空の文字列", ""],
  ])("%s（%s）は保存する形ではない", (_, text) => {
    expect(isInstantText(text)).toBe(false);
  });
});

describe("parseInstant", () => {
  it("保存する形の文字列を Temporal.Instant にし、formatInstant で元に戻る", () => {
    const text = "2026-12-24T01:02:03.004Z";
    const instant = parseInstant(text);
    expect(instant).toBeInstanceOf(Temporal.Instant);
    expect(instant.epochMilliseconds).toBe(Date.UTC(2026, 11, 24, 1, 2, 3, 4));
    expect(formatInstant(instant)).toBe(text);
  });

  it("保存する形でない文字列は RangeError にする", () => {
    expect(() => parseInstant("2026-12-24 01:02:03")).toThrow(RangeError);
    expect(() => parseInstant("2026-02-30T00:00:00.000Z")).toThrow(RangeError);
  });
});
