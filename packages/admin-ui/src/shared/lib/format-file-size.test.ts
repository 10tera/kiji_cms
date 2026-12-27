import { expect, it } from "vitest";
import { formatFileSize } from "./format-file-size";

it.each([
  [1, "1 KB"],
  [1025, "2 KB"],
  [1024 * 1024, "1 MB"],
  [1024 * 1024 * 2.56, "2.5 MB"],
  [10 * 1024 * 1024, "10 MB"],
])("%d バイトは %s", (bytes, expected) => {
  expect(formatFileSize(bytes)).toBe(expected);
});
