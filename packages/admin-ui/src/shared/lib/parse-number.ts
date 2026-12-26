/**
 * 数の欄の文字列を数にする。空なら undefined（値なし）、数として読めなければ NaN、
 * 大きすぎて別の整数に丸められるなら無限大（入力と違う整数を黙って保存しない。小数の桁が多すぎるときは丸める）。
 * 日本語の入力のまま打った全角の数字とマイナスも受け付ける
 */
export function parseNumber(text: string): number | undefined {
  const normalized = text
    .normalize("NFKC")
    // 変換の候補に出るマイナス（U+2212）は、NFKC では半角にならない
    .replace("\u2212", "-")
    .trim();
  if (normalized === "") {
    return undefined;
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return Number.NaN;
  }
  const value = Number(normalized);
  return Math.abs(value) > Number.MAX_SAFE_INTEGER
    ? Number.POSITIVE_INFINITY
    : value;
}
