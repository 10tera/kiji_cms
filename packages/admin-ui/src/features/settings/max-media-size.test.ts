import { describe, expect, it } from "vitest";
import { parseMaxMediaSize, toMegabytesText } from "./max-media-size";

describe("parseMaxMediaSize", () => {
  it.each([
    ["1", 1_048_576],
    ["50", 52_428_800],
    [" 20 ", 20_971_520],
    ["２０", 20_971_520],
  ])("%j をバイトにする", (text, bytes) => {
    expect(parseMaxMediaSize(text)).toBe(bytes);
  });

  it.each(["", " ", "0", "51", "-1", "1.5", "10MB", "abc"])(
    "%j は設定できない",
    (text) => {
      expect(parseMaxMediaSize(text)).toBeUndefined();
    },
  );
});

describe("toMegabytesText", () => {
  it("バイトを MB の数字にする", () => {
    expect(toMegabytesText(10_485_760)).toBe("10");
  });
});
