import { describe, expect, it } from "vitest";
import { lastPageOf } from "./last-page";

describe("lastPageOf", () => {
  it.each([
    [0, 1],
    [20, 1],
    [21, 2],
    [40, 2],
  ])("20 件ずつで全 %i 件なら、最後は %i ページ目", (totalCount, last) => {
    expect(lastPageOf({ totalCount, limit: 20 })).toBe(last);
  });
});
