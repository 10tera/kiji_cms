// 読み間違えやすい文字（0 と o、1 と l）を除いた 32 文字。1 バイトの下位 5 ビットで選ぶと偏りがない
const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** 乱数の 1 バイトを 1 文字（5 ビット分）にして、読み間違えにくい英小文字と数字の文字列を作る */
export function toRandomText(random: Uint8Array): string {
  return Array.from(random, (byte) =>
    ALPHABET.charAt(byte % ALPHABET.length),
  ).join("");
}
