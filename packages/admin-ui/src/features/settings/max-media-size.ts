import { maxMediaSizeSchema } from "@kiji/core";
import * as v from "valibot";
import { parseNumber } from "@/shared/lib/parse-number";

// 上限は、API ではバイト、画面では MB で扱う

const MEGABYTE = 1024 * 1024;

export function toMegabytesText(bytes: number): string {
  return String(bytes / MEGABYTE);
}

/** MB で入力した上限をバイトにする。設定できない値なら undefined */
export function parseMaxMediaSize(text: string): number | undefined {
  const megabytes = parseNumber(text);
  const result = v.safeParse(
    maxMediaSizeSchema,
    megabytes === undefined ? undefined : megabytes * MEGABYTE,
  );
  return result.success ? result.output : undefined;
}
