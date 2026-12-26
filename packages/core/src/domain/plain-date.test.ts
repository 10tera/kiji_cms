import { describe, expect, it } from "vitest";
import { formatPlainDate, isPlainDateText, parsePlainDate } from "./plain-date";

describe("formatPlainDate", () => {
  it("年 4 桁・月日 2 桁の形にする", () => {
    expect(formatPlainDate(Temporal.PlainDate.from("2026-12-24"))).toBe(
      "2026-12-24",
    );
    expect(formatPlainDate(new Temporal.PlainDate(2026, 1, 5))).toBe(
      "2026-01-05",
    );
  });

  it("ISO 8601 以外の暦の日付は、ISO 8601 の暦に直し、暦の注記を付けずに書く", () => {
    const japanese =
      Temporal.PlainDate.from("2026-12-24").withCalendar("japanese");
    expect(formatPlainDate(japanese)).toBe("2026-12-24");
  });

  it("0000 年と 9999 年は 4 桁で書ける", () => {
    expect(formatPlainDate(new Temporal.PlainDate(0, 1, 1))).toBe("0000-01-01");
    expect(formatPlainDate(new Temporal.PlainDate(9999, 12, 31))).toBe(
      "9999-12-31",
    );
  });

  it("年が 4 桁に収まらない日付は RangeError にする", () => {
    expect(() => formatPlainDate(new Temporal.PlainDate(10_000, 1, 1))).toThrow(
      RangeError,
    );
    expect(() => formatPlainDate(new Temporal.PlainDate(-1, 12, 31))).toThrow(
      RangeError,
    );
  });

  it("文字列の大小が日付の前後と一致する", () => {
    // 日付の順に並べてある。月・年の繰り上がりを含める
    const ascending = [
      "0999-12-31",
      "2026-01-31",
      "2026-02-01",
      "2026-12-24",
      "2027-01-01",
    ].map((text) => Temporal.PlainDate.from(text));
    for (let i = 1; i < ascending.length; i++) {
      const [earlier, later] = [ascending[i - 1], ascending[i]];
      if (!earlier || !later) throw new Error("unreachable");
      expect(Temporal.PlainDate.compare(earlier, later)).toBe(-1);
      expect(formatPlainDate(earlier) < formatPlainDate(later)).toBe(true);
    }
  });
});

describe("isPlainDateText", () => {
  it.each(["2026-12-24", "2024-02-29", "0000-01-01", "9999-12-31"])(
    "%s は保存する形",
    (text) => {
      expect(isPlainDateText(text)).toBe(true);
    },
  );

  it.each([
    ["時刻付き", "2026-12-24T00:00:00"],
    ["UTC の日時", "2026-12-24T00:00:00.000Z"],
    ["暦の注記付き", "2026-12-24[u-ca=japanese]"],
    ["区切りのない形", "20261224"],
    ["月日が 1 桁", "2026-1-5"],
    ["区切りがスラッシュ", "2026/12/24"],
    ["年が 6 桁", "+002026-12-24"],
    ["ない日付", "2026-02-30"],
    ["うるう年でない年の 2 月 29 日", "2026-02-29"],
    ["13 月", "2026-13-01"],
    ["0 日", "2026-12-00"],
    ["前後に空白", " 2026-12-24"],
    ["空の文字列", ""],
  ])("%s（%s）は保存する形ではない", (_, text) => {
    expect(isPlainDateText(text)).toBe(false);
  });
});

describe("parsePlainDate", () => {
  it("保存する形の文字列を Temporal.PlainDate にし、formatPlainDate で元に戻る", () => {
    const text = "2026-12-24";
    const date = parsePlainDate(text);
    expect(date).toBeInstanceOf(Temporal.PlainDate);
    expect([date.year, date.month, date.day]).toEqual([2026, 12, 24]);
    expect(formatPlainDate(date)).toBe(text);
  });

  it("保存する形でない文字列は RangeError にする", () => {
    expect(() => parsePlainDate("2026-02-30")).toThrow(RangeError);
    expect(() => parsePlainDate("2026-12-24T00:00:00.000Z")).toThrow(
      RangeError,
    );
  });
});
