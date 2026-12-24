import { describe, expect, it } from "vitest";
import { createUuidV7 } from "./uuid-v7";

const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const zeros = () => new Uint8Array(10);
const ones = () => new Uint8Array(10).fill(0xff);

describe("createUuidV7", () => {
  it("RFC 9562 の例と同じ値になる", () => {
    // RFC 9562 の付録 A.6 の例: 時刻 0x017F22E279B0（2022-02-22T19:22:22Z）、
    // rand_a 0xCC3、rand_b 0x18C4DC0C0C07398F → 017F22E2-79B0-7CC3-98C4-DC0C0C07398F
    const now = Temporal.Instant.fromEpochMilliseconds(0x017f22e279b0);
    const random = Uint8Array.of(
      0x0c,
      0xc3,
      0x18,
      0xc4,
      0xdc,
      0x0c,
      0x0c,
      0x07,
      0x39,
      0x8f,
    );
    expect(createUuidV7(now, random)).toBe(
      "017f22e2-79b0-7cc3-98c4-dc0c0c07398f",
    );
  });

  it("乱数の上位ビットにかかわらず、版は 7、種類は 0b10 になる", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(0);
    expect(createUuidV7(now, ones())).toBe(
      "00000000-0000-7fff-bfff-ffffffffffff",
    );
    expect(createUuidV7(now, zeros())).toBe(
      "00000000-0000-7000-8000-000000000000",
    );
  });

  it("先頭 48 ビットにミリ秒単位の時刻が入る", () => {
    const now = Temporal.Instant.from("2026-12-24T01:02:03.004Z");
    const id = createUuidV7(now, zeros());
    const timestamp = Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
    expect(timestamp).toBe(now.epochMilliseconds);
  });

  it("時刻が後なら、乱数にかかわらず文字列としても後に並ぶ", () => {
    // 前の時刻には最大の乱数、後の時刻には最小の乱数を使い、時刻が乱数より優先されることを確かめる
    const ascending = [
      "2026-12-24T01:02:03.004Z",
      "2026-12-24T01:02:03.005Z",
      "2026-12-24T01:02:04.000Z",
      "2027-01-01T00:00:00.000Z",
    ].map((text) => Temporal.Instant.from(text));
    for (let i = 1; i < ascending.length; i++) {
      const [earlier, later] = [ascending[i - 1], ascending[i]];
      if (earlier === undefined || later === undefined) {
        throw new Error("unreachable");
      }
      expect(createUuidV7(earlier, ones()) < createUuidV7(later, zeros())).toBe(
        true,
      );
    }
  });

  it("ミリ秒より細かい部分は切り捨てる（formatInstant と同じ）", () => {
    const truncated = createUuidV7(
      Temporal.Instant.from("2026-12-24T01:02:03.004999999Z"),
      zeros(),
    );
    const exact = createUuidV7(
      Temporal.Instant.from("2026-12-24T01:02:03.004Z"),
      zeros(),
    );
    expect(truncated).toBe(exact);
  });

  it("48 ビットに収まる最後の時刻まで作れ、その外は RangeError にする", () => {
    const last = Temporal.Instant.fromEpochMilliseconds(2 ** 48 - 1);
    expect(createUuidV7(last, zeros())).toBe(
      "ffffffff-ffff-7000-8000-000000000000",
    );
    expect(() =>
      createUuidV7(Temporal.Instant.fromEpochMilliseconds(2 ** 48), zeros()),
    ).toThrow(RangeError);
    expect(() =>
      createUuidV7(Temporal.Instant.fromEpochMilliseconds(-1), zeros()),
    ).toThrow(RangeError);
  });

  it("乱数が 10 バイトでなければ RangeError にする", () => {
    const now = Temporal.Instant.fromEpochMilliseconds(0);
    expect(() => createUuidV7(now, new Uint8Array(9))).toThrow(RangeError);
    expect(() => createUuidV7(now, new Uint8Array(11))).toThrow(RangeError);
  });

  it("乱数を省くと、同じ時刻でも毎回違う値になる", () => {
    const now = Temporal.Instant.from("2026-12-24T01:02:03.004Z");
    const ids = new Set(Array.from({ length: 100 }, () => createUuidV7(now)));
    expect(ids.size).toBe(100);
    for (const id of ids) {
      expect(id).toMatch(UUID_V7_PATTERN);
    }
  });
});
