import { describe, expect, it } from "vitest";
import { detectImageType } from "./image-type";

const bytes = (text: string) =>
  Uint8Array.from(text, (char) => char.charCodeAt(0));

describe("detectImageType", () => {
  it.each([
    ["JPEG", "\xff\xd8\xff\xe0", "image/jpeg"],
    ["PNG", "\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "image/png"],
    ["GIF（87a）", "GIF87a", "image/gif"],
    ["GIF（89a）", "GIF89a", "image/gif"],
    ["WebP", "RIFF\x10\0\0\0WEBPVP8 ", "image/webp"],
    ["AVIF", "\0\0\0\x1cftypavif\0\0\0\0mif1avifmiaf", "image/avif"],
    ["AVIF（アニメーション）", "\0\0\0\x14ftypavis\0\0\0\0msf1", "image/avif"],
    [
      "AVIF（主な形式が mif1）",
      "\0\0\0\x18ftypmif1\0\0\0\0miafavif",
      "image/avif",
    ],
  ])("%s を見分ける", (_label, text, type) => {
    expect(detectImageType(bytes(text))).toBe(type);
  });

  it.each([
    ["空", ""],
    ["SVG", '<svg xmlns="http://www.w3.org/2000/svg">'],
    ["HTML", "<!doctype html><script>alert(1)</script>"],
    ["途中で切れた PNG", "\x89PNG"],
    ["WebP でない RIFF（WAV）", "RIFF\x10\0\0\0WAVEfmt "],
    ["HEIC", "\0\0\0\x18ftypheic\0\0\0\0mif1heic"],
    ["MP4", "\0\0\0\x18ftypisom\0\0\0\0isommp42"],
    ["版が avif に見えるだけ", "\0\0\0\x14ftypisomavifisom"],
    ["ftyp の外に avif がある", "\0\0\0\x14ftypisom\0\0\0\0isomavif"],
  ])("%sは null にする", (_label, text) => {
    expect(detectImageType(bytes(text))).toBeNull();
  });
});
